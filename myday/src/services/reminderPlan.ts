import type { Db } from '@/database/types';
import { listEventsBetween } from '@/features/agenda/repository';
import { isScheduled } from '@/features/habits/streak';
import { getPreferences } from '@/features/settings/preferences';
import { addDays, fromDayKey, plural, toDayKey, weekdayIndex, type DayKey } from '@/utils/dates';

import { getSnoozed } from './snooze';

/** Ce que la notification concerne, pour ses boutons « Terminer » et « Dans 10 min ». */
export interface ReminderTarget {
  kind: 'task' | 'event' | 'habit';
  id: number;
  /** Identifie le rappel : une série d'événements en a un par jour. */
  key: string;
}

export interface PlannedReminder {
  id: string;
  title: string;
  body: string;
  url: string;
  target?: ReminderTarget;
  trigger: { kind: 'date'; at: number } | { kind: 'weekly'; weekday: number; hour: number; minute: number };
}

/** Vrai si le rappel décrit par `signature` (son contenu en JSON) devait déjà s'afficher. */
export function isDue(signature: unknown, now: number): boolean {
  if (typeof signature !== 'string') return false;
  const { trigger } = JSON.parse(signature) as PlannedReminder;
  return trigger.kind === 'date' && trigger.at <= now;
}

/** Android refuse plus de 500 alarmes par application : on programme les plus proches. */
const MAX_DATED_REMINDERS = 200;

/** Les événements répétés sont programmés sur cette période, prolongée à chaque ouverture de l'application. */
const REPEAT_DAYS = 60;

interface DatedRow {
  id: number;
  /** Partie unique de l'identifiant de la notification. */
  key: string;
  params: string;
  title: string;
  day: string;
  time: string;
  reminder_minutes: number;
}

function datedReminder(kind: 'task' | 'event', row: DatedRow): PlannedReminder & { at: number } {
  const at = fromDayKey(row.day, row.time).getTime() - row.reminder_minutes * 60_000;
  const when = toDayKey(new Date(at)) === row.day ? `à ${row.time}` : `demain à ${row.time}`;
  return {
    id: `myday-${kind}-${row.key}`,
    target: { kind, id: row.id, key: `${kind}-${row.key}` },
    title: row.title,
    body: kind === 'task' ? `Tâche prévue ${when}` : `Événement ${when}`,
    url: `/${kind}-form?${row.params}`,
    trigger: { kind: 'date', at },
    at,
  };
}

/**
 * Liste complète des rappels qui doivent exister, calculée à partir de la base.
 * La fin du minuteur Focus n'en fait pas partie : `liveTimer` s'en charge.
 */
export async function planReminders(db: Db, now: number): Promise<PlannedReminder[]> {
  const today = toDayKey(new Date(now));
  const preferences = await getPreferences(db);
  const snoozed = await getSnoozed(db);
  // Un rappel reporté peut concerner un jour passé : reporté à 23 h 55, il sonne le lendemain.
  const waiting = Object.keys(snoozed).filter((key) => snoozed[key]! > now);
  const from = waiting.length > 0 ? '' : today;
  const firstDay = waiting.flatMap((key) => /\d{4}-\d{2}-\d{2}$/.exec(key)?.[0] ?? []).sort()[0] ?? today;
  const tasks = !preferences.notifyTasks ? [] : await db.getAllAsync<Omit<DatedRow, 'key' | 'params'>>(
    `SELECT id, title, due_date AS day, due_time AS time, reminder_minutes FROM tasks
     WHERE completed_at IS NULL AND due_date >= ? AND due_time IS NOT NULL AND reminder_minutes IS NOT NULL`,
    from,
  );
  const singles = !preferences.notifyEvents ? [] : await db.getAllAsync<Omit<DatedRow, 'key' | 'params'>>(
    `SELECT id, title, day, start_time AS time, reminder_minutes FROM events
     WHERE repeat IS NULL AND day >= ? AND start_time IS NOT NULL AND reminder_minutes IS NOT NULL`,
    from,
  );
  const upcoming = preferences.notifyEvents ? await listEventsBetween(db, firstDay < today ? firstDay : today, addDays(today, REPEAT_DAYS)) : [];
  const repeated = upcoming.flatMap((event) =>
    event.repeat && event.start_time && event.reminder_minutes !== null
      ? [{ ...event, time: event.start_time, reminder_minutes: event.reminder_minutes }]
      : [],
  );
  const dated = [
    ...tasks.map((row) => datedReminder('task', { ...row, key: `${row.id}`, params: `id=${row.id}` })),
    ...singles.map((row) => datedReminder('event', { ...row, key: `${row.id}`, params: `id=${row.id}` })),
    ...repeated.map((row) =>
      datedReminder('event', { ...row, key: `${row.id}-${row.day}`, params: `id=${row.id}&day=${row.day}` }),
    ),
  ]
    .flatMap((reminder) => {
      // Un rappel reporté s'ajoute au rappel normal, tant que l'élément existe et n'est pas terminé.
      const at = snoozed[reminder.target!.key];
      if (at === undefined) return [reminder];
      const again = { ...reminder, id: reminder.id.replace('myday-', 'myday-snooze-'), at };
      return [reminder, { ...again, trigger: { kind: 'date' as const, at } }];
    })
    .filter((reminder) => reminder.at > now)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_DATED_REMINDERS)
    .map(({ at: _at, ...reminder }) => reminder);

  const habits = !preferences.notifyHabits ? [] : await db.getAllAsync<{
    id: number; name: string; weekdays: string; reminder_time: string; done_today: number;
  }>(
    `SELECT id, name, weekdays, reminder_time,
       EXISTS (SELECT 1 FROM habit_logs WHERE habit_id = habits.id AND day = ?) AS done_today
     FROM habits WHERE reminder_time IS NOT NULL`,
    today,
  );
  const todayIndex = weekdayIndex(today);
  const weekly = habits.flatMap((habit): PlannedReminder[] => {
    const [hour = 0, minute = 0] = habit.reminder_time.split(':').map(Number);
    // Déjà faite aujourd'hui : le rappel de ce jour-là reprend la semaine prochaine.
    const silenced = habit.done_today === 1 && fromDayKey(today, habit.reminder_time).getTime() > now;
    const nextWeek = fromDayKey(addDays(today, 7), habit.reminder_time).getTime();
    return [...habit.weekdays].flatMap((flag, index) =>
      flag === '1'
        ? [
            {
              id: `myday-habit-${habit.id}-${index}`,
              title: habit.name,
              body: "C'est le moment de ton habitude.",
              url: `/habit/${habit.id}`,
              target: { kind: 'habit', id: habit.id, key: `habit-${habit.id}` },
              // Expo compte les jours de 1 (dimanche) à 7 (samedi) ; nous de 0 (lundi) à 6 (dimanche).
              trigger:
                silenced && index === todayIndex
                  ? { kind: 'date', at: nextWeek }
                  : { kind: 'weekly', weekday: ((index + 1) % 7) + 1, hour, minute },
            },
          ]
        : [],
    );
  });

  return [...dated, ...weekly, ...(await planSummaries(db, now, preferences))];
}

/** Les résumés sont préparés pour une semaine ; ils s'arrêtent si l'application n'est plus ouverte. */
const SUMMARY_DAYS = 7;

const join = (parts: string[]) =>
  parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}`;

/**
 * Programme du matin et bilan du soir. Les données ne changent que dans l'application, qui recalcule
 * ce plan à chaque modification : les nombres annoncés sont donc toujours exacts. Un jour vide reste silencieux.
 */
async function planSummaries(
  db: Db,
  now: number,
  { morning, evening }: { morning: string | null; evening: string | null },
): Promise<PlannedReminder[]> {
  if (!morning && !evening) return [];
  const today = toDayKey(new Date(now));
  const last = addDays(today, SUMMARY_DAYS - 1);
  const tasks = await db.getAllAsync<{ day: DayKey }>(
    'SELECT due_date AS day FROM tasks WHERE completed_at IS NULL AND due_date <= ?',
    last,
  );
  const events = await listEventsBetween(db, today, last);
  const habits = await db.getAllAsync<{ id: number; weekdays: string }>('SELECT id, weekdays FROM habits');
  const logs = await db.getAllAsync<{ habit_id: number; day: DayKey }>(
    'SELECT habit_id, day FROM habit_logs WHERE day >= ?',
    today,
  );
  const done = new Set(logs.map((log) => `${log.habit_id}|${log.day}`));

  return Array.from({ length: SUMMARY_DAYS }, (_, index) => addDays(today, index)).flatMap((day) => {
    const late = tasks.filter((task) => task.day < day).length;
    const open = late + tasks.filter((task) => task.day === day).length;
    const habitsLeft = habits.filter(
      (habit) => isScheduled(habit.weekdays, day) && !done.has(`${habit.id}|${day}`),
    ).length;
    const eventCount = events.filter((event) => event.day === day).length;
    const taskText = open > 0 ? [plural(open, 'tâche') + (late > 0 ? ` (dont ${late} en retard)` : '')] : [];
    const habitText = habitsLeft > 0 ? [plural(habitsLeft, 'habitude')] : [];
    const summary = (kind: string, time: string | null, title: string, parts: string[]): PlannedReminder[] => {
      const at = time ? fromDayKey(day, time).getTime() : 0;
      if (at <= now || parts.length === 0) return [];
      return [{ id: `myday-${kind}-${day}`, title, body: `${join(parts)}.`, url: '/', trigger: { kind: 'date', at } }];
    };
    return [
      ...summary('matin', morning, 'Ton programme du jour', [
        ...taskText,
        ...(eventCount > 0 ? [plural(eventCount, 'événement')] : []),
        ...habitText,
      ]),
      ...summary('soir', evening, "Ce qu'il reste aujourd'hui", [...taskText, ...habitText]),
    ];
  });
}
