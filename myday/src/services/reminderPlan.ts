import type { Db } from '@/database/types';
import { getStoredTimer } from '@/features/focus/repository';
import { endsAt } from '@/features/focus/timer';
import { fromDayKey } from '@/utils/dates';

export interface PlannedReminder {
  id: string;
  title: string;
  body: string;
  url: string;
  trigger: { kind: 'date'; at: number } | { kind: 'weekly'; weekday: number; hour: number; minute: number };
}

/** Android refuse plus de 500 alarmes par application : on programme les plus proches. */
const MAX_DATED_REMINDERS = 200;

interface DatedRow {
  id: number;
  title: string;
  day: string;
  time: string;
  reminder_minutes: number;
}

function datedReminder(kind: 'task' | 'event', row: DatedRow): PlannedReminder & { at: number } {
  const at = fromDayKey(row.day, row.time).getTime() - row.reminder_minutes * 60_000;
  return {
    id: `myday-${kind}-${row.id}`,
    title: row.title,
    body: kind === 'task' ? `Tâche prévue à ${row.time}` : `Événement à ${row.time}`,
    url: `/${kind}-form?id=${row.id}`,
    trigger: { kind: 'date', at },
    at,
  };
}

/** Liste complète des rappels qui doivent exister, calculée à partir de la base. */
export async function planReminders(db: Db, now: number): Promise<PlannedReminder[]> {
  const tasks = await db.getAllAsync<DatedRow>(
    `SELECT id, title, due_date AS day, due_time AS time, reminder_minutes FROM tasks
     WHERE completed_at IS NULL AND due_date IS NOT NULL AND due_time IS NOT NULL
       AND reminder_minutes IS NOT NULL`,
  );
  const events = await db.getAllAsync<DatedRow>(
    `SELECT id, title, day, start_time AS time, reminder_minutes FROM events
     WHERE start_time IS NOT NULL AND reminder_minutes IS NOT NULL`,
  );
  const dated = [
    ...tasks.map((row) => datedReminder('task', row)),
    ...events.map((row) => datedReminder('event', row)),
  ]
    .filter((reminder) => reminder.at > now)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_DATED_REMINDERS)
    .map(({ at: _at, ...reminder }) => reminder);

  const habits = await db.getAllAsync<{ id: number; name: string; weekdays: string; reminder_time: string }>(
    'SELECT id, name, weekdays, reminder_time FROM habits WHERE reminder_time IS NOT NULL',
  );
  const weekly = habits.flatMap((habit): PlannedReminder[] => {
    const [hour = 0, minute = 0] = habit.reminder_time.split(':').map(Number);
    return [...habit.weekdays].flatMap((flag, index) =>
      flag === '1'
        ? [
            {
              id: `myday-habit-${habit.id}-${index}`,
              title: habit.name,
              body: "C'est le moment de ton habitude.",
              url: '/habits',
              // Expo compte les jours de 1 (dimanche) à 7 (samedi) ; nous de 0 (lundi) à 6 (dimanche).
              trigger: { kind: 'weekly', weekday: ((index + 1) % 7) + 1, hour, minute },
            },
          ]
        : [],
    );
  });

  const timer = await getStoredTimer(db);
  const end = timer ? endsAt(timer) : null;
  const focus: PlannedReminder[] =
    timer && end !== null && end > now
      ? [
          {
            id: 'myday-focus-end',
            title: timer.phase === 'focus' ? 'Session Focus terminée' : 'Pause terminée',
            body: timer.phase === 'focus' ? 'Bravo ! Prends une pause.' : 'Prêt pour une nouvelle session ?',
            url: '/focus',
            trigger: { kind: 'date', at: end },
          },
        ]
      : [];

  return [...focus, ...dated, ...weekly];
}
