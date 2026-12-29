import type { Db } from '@/database/types';
import type { DayKey } from '@/utils/dates';

import { computeStreak, isScheduled } from './streak';

export interface Habit {
  id: number;
  name: string;
  icon: string;
  color: string;
  weekdays: string;
  reminder_time: string | null;
  start_day: string;
}

export type HabitInput = Omit<Habit, 'id' | 'start_day'>;

export interface HabitProgress extends Habit {
  doneDays: ReadonlySet<DayKey>;
  streak: number;
  scheduledToday: boolean;
  doneToday: boolean;
}

export async function listHabits(db: Db, today: DayKey): Promise<HabitProgress[]> {
  const habits = await db.getAllAsync<Habit>('SELECT * FROM habits ORDER BY id');
  const logs = await db.getAllAsync<{ habit_id: number; day: string }>(
    'SELECT habit_id, day FROM habit_logs WHERE day <= ?',
    today,
  );
  const daysByHabit = new Map<number, Set<DayKey>>();
  for (const { habit_id, day } of logs) {
    const days = daysByHabit.get(habit_id) ?? new Set<DayKey>();
    daysByHabit.set(habit_id, days.add(day));
  }
  return habits.map((habit) => {
    const doneDays = daysByHabit.get(habit.id) ?? new Set<DayKey>();
    return {
      ...habit,
      doneDays,
      streak: computeStreak(habit.weekdays, doneDays, today),
      scheduledToday: isScheduled(habit.weekdays, today),
      doneToday: doneDays.has(today),
    };
  });
}

export function getHabit(db: Db, id: number): Promise<Habit | null> {
  return db.getFirstAsync<Habit>('SELECT * FROM habits WHERE id = ?', id);
}

/** Jours où l'habitude a été faite. */
export async function listHabitDays(db: Db, id: number): Promise<DayKey[]> {
  const rows = await db.getAllAsync<{ day: DayKey }>('SELECT day FROM habit_logs WHERE habit_id = ? ORDER BY day', id);
  return rows.map((row) => row.day);
}

export async function saveHabit(
  db: Db,
  id: number | null,
  input: HabitInput,
  today: DayKey,
  now: number,
): Promise<void> {
  const values = [input.name.trim(), input.icon, input.color, input.weekdays, input.reminder_time];
  if (id === null) {
    await db.runAsync(
      `INSERT INTO habits (name, icon, color, weekdays, reminder_time, start_day, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ...values,
      today,
      now,
    );
  } else {
    await db.runAsync(
      'UPDATE habits SET name = ?, icon = ?, color = ?, weekdays = ?, reminder_time = ? WHERE id = ?',
      ...values,
      id,
    );
  }
}

export async function setHabitDone(db: Db, id: number, day: DayKey, done: boolean): Promise<void> {
  await db.runAsync(
    done
      ? 'INSERT OR IGNORE INTO habit_logs (habit_id, day) VALUES (?, ?)'
      : 'DELETE FROM habit_logs WHERE habit_id = ? AND day = ?',
    id,
    day,
  );
}

export async function deleteHabit(db: Db, id: number): Promise<void> {
  await db.runAsync('DELETE FROM habits WHERE id = ?', id);
}
