import type { Db } from '@/database/types';
import { toDayKey } from '@/utils/dates';

export type Priority = 0 | 1 | 2;

export interface Task {
  id: number;
  title: string;
  notes: string;
  priority: Priority;
  due_date: string | null;
  due_time: string | null;
  reminder_minutes: number | null;
  project_id: number | null;
  completed_at: number | null;
  project_name: string | null;
  project_color: string | null;
}

export type TaskInput = Pick<
  Task,
  'title' | 'notes' | 'priority' | 'due_date' | 'due_time' | 'reminder_minutes' | 'project_id'
>;

export type TaskFilter = 'today' | 'upcoming' | 'undated' | 'done';

const SELECT = `SELECT t.id, t.title, t.notes, t.priority, t.due_date, t.due_time, t.reminder_minutes,
  t.project_id, t.completed_at, p.name AS project_name, p.color AS project_color
  FROM tasks t LEFT JOIN projects p ON p.id = t.project_id`;

const OPEN_ORDER = `ORDER BY t.due_date IS NULL, t.due_date, t.due_time IS NULL, t.due_time,
  t.priority DESC, t.id`;

export function listTasks(db: Db, filter: TaskFilter, today: string): Promise<Task[]> {
  switch (filter) {
    case 'today': // Les tâches en retard restent visibles tant qu'elles ne sont pas faites.
      return db.getAllAsync<Task>(
        `${SELECT} WHERE t.completed_at IS NULL AND t.due_date <= ? ${OPEN_ORDER}`,
        today,
      );
    case 'upcoming':
      return db.getAllAsync<Task>(
        `${SELECT} WHERE t.completed_at IS NULL AND t.due_date > ? ${OPEN_ORDER}`,
        today,
      );
    case 'undated':
      return db.getAllAsync<Task>(
        `${SELECT} WHERE t.completed_at IS NULL AND t.due_date IS NULL ${OPEN_ORDER}`,
      );
    case 'done':
      return db.getAllAsync<Task>(
        `${SELECT} WHERE t.completed_at IS NOT NULL ORDER BY t.completed_at DESC LIMIT 200`,
      );
  }
}

/** Tâches de la journée pour l'accueil : en retard, prévues aujourd'hui, et celles d'aujourd'hui déjà faites. */
export function listTodayTasks(db: Db, today: string): Promise<Task[]> {
  return db.getAllAsync<Task>(
    `${SELECT} WHERE (t.completed_at IS NULL AND t.due_date <= ?)
       OR (t.completed_at IS NOT NULL AND (t.due_date = ? OR t.completed_day = ?))
     ORDER BY t.completed_at IS NOT NULL, t.due_date, t.due_time IS NULL, t.due_time, t.priority DESC, t.id`,
    today,
    today,
    today,
  );
}

export function listTasksOfDay(db: Db, day: string): Promise<Task[]> {
  return db.getAllAsync<Task>(
    `${SELECT} WHERE t.due_date = ? ORDER BY t.due_time IS NULL, t.due_time, t.priority DESC, t.id`,
    day,
  );
}

export function listProjectTasks(db: Db, projectId: number): Promise<Task[]> {
  return db.getAllAsync<Task>(
    `${SELECT} WHERE t.project_id = ?
     ORDER BY t.completed_at IS NOT NULL, t.due_date IS NULL, t.due_date, t.due_time, t.priority DESC, t.id`,
    projectId,
  );
}

/** Tâches ouvertes proposées pour une session Focus. */
export function listOpenTasks(db: Db): Promise<Task[]> {
  return db.getAllAsync<Task>(`${SELECT} WHERE t.completed_at IS NULL ${OPEN_ORDER} LIMIT 100`);
}

export function getTask(db: Db, id: number): Promise<Task | null> {
  return db.getFirstAsync<Task>(`${SELECT} WHERE t.id = ?`, id);
}

const values = (input: TaskInput) =>
  [
    input.title.trim(),
    input.notes.trim(),
    input.priority,
    input.due_date,
    input.due_date ? input.due_time : null,
    input.due_date && input.due_time ? input.reminder_minutes : null,
    input.project_id,
  ] as const;

export async function saveTask(db: Db, id: number | null, input: TaskInput, now: number): Promise<void> {
  if (id === null) {
    await db.runAsync(
      `INSERT INTO tasks (title, notes, priority, due_date, due_time, reminder_minutes, project_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ...values(input),
      now,
    );
  } else {
    await db.runAsync(
      `UPDATE tasks SET title = ?, notes = ?, priority = ?, due_date = ?, due_time = ?,
         reminder_minutes = ?, project_id = ? WHERE id = ?`,
      ...values(input),
      id,
    );
  }
}

export async function setTaskDone(db: Db, id: number, done: boolean, now: number): Promise<void> {
  await db.runAsync(
    'UPDATE tasks SET completed_at = ?, completed_day = ? WHERE id = ?',
    done ? now : null,
    done ? toDayKey(new Date(now)) : null,
    id,
  );
}

export async function deleteTask(db: Db, id: number): Promise<void> {
  await db.runAsync('DELETE FROM tasks WHERE id = ?', id);
}
