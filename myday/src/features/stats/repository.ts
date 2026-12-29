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

export interface ProjectFocus {
  name: string;
  color: string;
  seconds: number;
}

/** Temps de Focus par projet, du plus long au plus court. */
export async function getFocusByProject(db: Db, from: DayKey, to: DayKey): Promise<ProjectFocus[]> {
  return db.getAllAsync<ProjectFocus>(
    `SELECT COALESCE(p.name, 'Sans projet') AS name, COALESCE(p.color, '#80838F') AS color,
       SUM(s.duration_seconds) AS seconds
     FROM focus_sessions s LEFT JOIN tasks t ON t.id = s.task_id LEFT JOIN projects p ON p.id = t.project_id
     WHERE s.day BETWEEN ? AND ? GROUP BY p.id ORDER BY seconds DESC`,
    from,
    to,
  );
}

export interface HabitRate {
  id: number;
  name: string;
  color: string;
  done: number;
  planned: number;
}

/** Réussite de chaque habitude sur la période, depuis sa création. */
export async function getHabitRates(db: Db, today: DayKey, count: number): Promise<HabitRate[]> {
  const days = lastDays(today, count);
  const habits = await db.getAllAsync<{
    id: number; name: string; color: string; weekdays: string; start_day: string;
  }>('SELECT id, name, color, weekdays, start_day FROM habits ORDER BY id');
  const logs = await db.getAllAsync<{ habit_id: number; day: string }>(
    'SELECT habit_id, day FROM habit_logs WHERE day BETWEEN ? AND ?',
    days[0]!,
    today,
  );
  const logged = new Set(logs.map((row) => `${row.habit_id}|${row.day}`));
  return habits
    .map(({ id, name, color, weekdays, start_day }) => {
      const planned = days.filter((day) => day >= start_day && isScheduled(weekdays, day));
      return {
        id, name, color,
        planned: planned.length,
        done: planned.filter((day) => logged.has(`${id}|${day}`)).length,
      };
    })
    .filter((habit) => habit.planned > 0);
}
