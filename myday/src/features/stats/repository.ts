import type { Db } from '@/database/types';
import { isScheduled } from '@/features/habits/streak';
import { lastDays, type DayKey } from '@/utils/dates';

export interface DayStats {
  day: DayKey;
  tasksDone: number;
  focusSeconds: number;
  habitsDone: number;
  habitsPlanned: number;
}

/** Statistiques jour par jour sur les `count` derniers jours, aujourd'hui compris. */
export async function getStats(db: Db, today: DayKey, count: number): Promise<DayStats[]> {
  const days = lastDays(today, count);
  const from = days[0]!;

  const tasks = await db.getAllAsync<{ day: string; total: number }>(
    'SELECT completed_day AS day, COUNT(*) AS total FROM tasks WHERE completed_day BETWEEN ? AND ? GROUP BY completed_day',
    from,
    today,
  );
  const focus = await db.getAllAsync<{ day: string; total: number }>(
    'SELECT day, SUM(duration_seconds) AS total FROM focus_sessions WHERE day BETWEEN ? AND ? GROUP BY day',
    from,
    today,
  );
  const habits = await db.getAllAsync<{ id: number; weekdays: string; start_day: string }>(
    'SELECT id, weekdays, start_day FROM habits',
  );
  const logs = await db.getAllAsync<{ habit_id: number; day: string }>(
    'SELECT habit_id, day FROM habit_logs WHERE day BETWEEN ? AND ?',
    from,
    today,
  );

  const tasksByDay = new Map(tasks.map((row) => [row.day, row.total]));
  const focusByDay = new Map(focus.map((row) => [row.day, row.total]));
  const logged = new Set(logs.map((row) => `${row.habit_id}|${row.day}`));

  return days.map((day) => {
    const planned = habits.filter((habit) => habit.start_day <= day && isScheduled(habit.weekdays, day));
    return {
      day,
      tasksDone: tasksByDay.get(day) ?? 0,
      focusSeconds: focusByDay.get(day) ?? 0,
      habitsPlanned: planned.length,
      habitsDone: planned.filter((habit) => logged.has(`${habit.id}|${day}`)).length,
    };
  });
}
