import type { Db } from '@/database/types';
import { listEventsBetween } from '@/features/agenda/repository';
import { getStoredTimer } from '@/features/focus/repository';
import { getSoundSettings } from '@/features/focus/sound';
import { endsAt } from '@/features/focus/timer';
import { addDays, fromDayKey, toDayKey, weekdayIndex } from '@/utils/dates';

export interface PlannedReminder {
  id: string;
  title: string;
  body: string;
  url: string;
  /** Canal Android, qui décide du son. Par défaut, celui des rappels. */
  channel?: 'focus' | 'focus-discret';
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
    title: row.title,
    body: kind === 'task' ? `Tâche prévue ${when}` : `Événement ${when}`,
    url: `/${kind}-form?${row.params}`,
    trigger: { kind: 'date', at },
    at,
  };
}

/** Liste complète des rappels qui doivent exister, calculée à partir de la base. */
export async function planReminders(db: Db, now: number): Promise<PlannedReminder[]> {
  const today = toDayKey(new Date(now));
  const tasks = await db.getAllAsync<Omit<DatedRow, 'key' | 'params'> & { id: number }>(
    `SELECT id, title, due_date AS day, due_time AS time, reminder_minutes FROM tasks
     WHERE completed_at IS NULL AND due_date >= ? AND due_time IS NOT NULL AND reminder_minutes IS NOT NULL`,
    today,
  );
  const singles = await db.getAllAsync<Omit<DatedRow, 'key' | 'params'> & { id: number }>(
    `SELECT id, title, day, start_time AS time, reminder_minutes FROM events
     WHERE repeat IS NULL AND day >= ? AND start_time IS NOT NULL AND reminder_minutes IS NOT NULL`,
    today,
  );
  const repeated = (await listEventsBetween(db, today, addDays(today, REPEAT_DAYS))).flatMap((event) =>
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
    .filter((reminder) => reminder.at > now)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_DATED_REMINDERS)
    .map(({ at: _at, ...reminder }) => reminder);

  const habits = await db.getAllAsync<{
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

  const timer = await getStoredTimer(db);
  const end = timer ? endsAt(timer) : null;
  const sound = await getSoundSettings(db);
  const focus: PlannedReminder[] =
    timer && end !== null && end > now
      ? [
          {
            id: 'myday-focus-end',
            title: timer.phase === 'focus' ? 'Session Focus terminée' : 'Pause terminée',
            body: timer.phase === 'focus' ? 'Bravo ! Prends une pause.' : 'Prêt pour une nouvelle session ?',
            url: '/focus',
            channel: sound.enabled && sound.chimes ? 'focus' : 'focus-discret',
            trigger: { kind: 'date', at: end },
          },
        ]
      : [];

  return [...focus, ...dated, ...weekly];
}
