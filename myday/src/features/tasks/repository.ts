import type { Db } from '@/database/types';
import { addDays, toDayKey, type DayKey } from '@/utils/dates';
import { occurrenceFrom, type SimpleRepeat } from '@/utils/recurrence';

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
  completed_day: string | null;
  repeat: SimpleRepeat | null;
  /** Durée estimée en minutes, ou null si elle n'a pas été précisée. */
  duration: number | null;
  project_name: string | null;
  project_color: string | null;
  subtasks_total: number;
  subtasks_done: number;
}

export interface Subtask {
  id: number;
  title: string;
  done: boolean;
}

/** Sous-tâche en cours d'édition : `id` absent tant qu'elle n'est pas enregistrée. */
export type SubtaskInput = Omit<Subtask, 'id'> & { id?: number };

/** Ajoute le texte saisi à la liste, s'il y en a un. */
export const withDraft = (subtasks: SubtaskInput[], draft: string): SubtaskInput[] =>
  draft.trim() === '' ? subtasks : [...subtasks, { title: draft.trim(), done: false }];

export type TaskInput = Pick<
  Task,
  'title' | 'notes' | 'priority' | 'due_date' | 'due_time' | 'reminder_minutes' | 'project_id' | 'repeat'
> & Partial<Pick<Task, 'duration'>>;

export type TaskFilter = 'today' | 'upcoming' | 'undated' | 'done';

const SELECT = `SELECT t.id, t.title, t.notes, t.priority, t.due_date, t.due_time, t.reminder_minutes,
  t.project_id, t.completed_at, t.completed_day, t.repeat, t.duration, p.name AS project_name, p.color AS project_color,
  (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id) AS subtasks_total,
  (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id AND s.done = 1) AS subtasks_done
  FROM tasks t LEFT JOIN projects p ON p.id = t.project_id`;

const OPEN_ORDER = `ORDER BY t.due_date IS NULL, t.due_date, t.due_time IS NULL, t.due_time,
  t.priority DESC, t.id`;

/** Nombre de tâches terminées affichées, pour garder une liste rapide après des années d'utilisation. */
export const DONE_LIMIT = 200;

export function listTasks(db: Db, filter: TaskFilter, today: string): Promise<Task[]> {
  switch (filter) {
    case 'today': // Les tâches en retard restent visibles tant qu'elles ne sont pas faites.
      return db.getAllAsync<Task>(`${SELECT} WHERE t.completed_at IS NULL AND t.due_date <= ? ${OPEN_ORDER}`, today);
    case 'upcoming':
      return db.getAllAsync<Task>(`${SELECT} WHERE t.completed_at IS NULL AND t.due_date > ? ${OPEN_ORDER}`, today);
    case 'undated':
      return db.getAllAsync<Task>(`${SELECT} WHERE t.completed_at IS NULL AND t.due_date IS NULL ${OPEN_ORDER}`);
    case 'done':
      return db.getAllAsync<Task>(`${SELECT} WHERE t.completed_at IS NOT NULL ORDER BY t.completed_at DESC LIMIT ${DONE_LIMIT}`);
  }
}

export interface DayProgress {
  done: number;
  total: number;
  /** Avancement réel, sous-tâches comprises, de 0 à `total`. */
  progress: number;
}

/**
 * Part accomplie d'une tâche, de 0 à 1. Les sous-tâches cochées comptent, mais il reste toujours
 * une part tant que la tâche elle-même n'est pas terminée. Même règle que dans `getDayProgress`.
 */
export const taskProgress = (task: Pick<Task, 'completed_at' | 'subtasks_done' | 'subtasks_total'>) =>
  task.completed_at !== null ? 1 : task.subtasks_done / (task.subtasks_total + 1);

/** Avancement des tâches de la journée ; mêmes règles que `listTodayTasks`. */
export async function getDayProgress(db: Db, today: string): Promise<DayProgress> {
  const row = await db.getFirstAsync<DayProgress>(
    `SELECT COUNT(completed_at) AS done, COUNT(*) AS total,
       COALESCE(SUM(CASE WHEN completed_at IS NOT NULL THEN 1.0 ELSE
         (SELECT TOTAL(s.done) / (COUNT(*) + 1) FROM subtasks s WHERE s.task_id = tasks.id) END), 0) AS progress
     FROM tasks
     WHERE (completed_at IS NULL AND due_date <= ?)
       OR (completed_at IS NOT NULL AND (due_date = ? OR completed_day = ?))`,
    today,
    today,
    today,
  );
  return row ?? { done: 0, total: 0, progress: 0 };
}

export type TaskCounts = Record<TaskFilter, number>;

export async function countTasks(db: Db, today: string): Promise<TaskCounts> {
  const row = await db.getFirstAsync<TaskCounts>(
    `SELECT COALESCE(SUM(completed_at IS NULL AND due_date <= ?), 0) AS today,
       COALESCE(SUM(completed_at IS NULL AND due_date > ?), 0) AS upcoming,
       COALESCE(SUM(completed_at IS NULL AND due_date IS NULL), 0) AS undated,
       COUNT(completed_at) AS done FROM tasks`,
    today,
    today,
  );
  return row ?? { today: 0, upcoming: 0, undated: 0, done: 0 };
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

/** Tâches datées entre deux jours inclus, dans l'ordre des jours puis des heures. */
export function listTasksBetween(db: Db, from: string, to: string): Promise<Task[]> {
  return db.getAllAsync<Task>(
    `${SELECT} WHERE t.due_date BETWEEN ? AND ?
     ORDER BY t.due_date, t.due_time IS NULL, t.due_time, t.priority DESC, t.id`,
    from,
    to,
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

export async function listSubtasks(db: Db, taskId: number): Promise<Subtask[]> {
  const rows = await db.getAllAsync<{ id: number; title: string; done: number }>(
    'SELECT id, title, done FROM subtasks WHERE task_id = ? ORDER BY position, id',
    taskId,
  );
  return rows.map((row) => ({ ...row, done: row.done === 1 }));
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
    input.due_date ? input.repeat : null,
    input.duration ?? null,
  ] as const;

/** Enregistre la tâche et renvoie son identifiant. */
export async function saveTask(db: Db, id: number | null, input: TaskInput, now: number): Promise<number> {
  if (id === null) {
    const { lastInsertRowId } = await db.runAsync(
      `INSERT INTO tasks (title, notes, priority, due_date, due_time, reminder_minutes, project_id, repeat,
         duration, repeat_anchor, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...values(input),
      input.due_date,
      now,
    );
    return lastInsertRowId;
  }
  await db.runAsync(
    // Le jour de référence d'une répétition ne change que si l'utilisateur déplace la tâche.
    `UPDATE tasks SET repeat_anchor = CASE WHEN due_date IS ? THEN repeat_anchor ELSE ? END,
       title = ?, notes = ?, priority = ?, due_date = ?, due_time = ?,
       reminder_minutes = ?, project_id = ?, repeat = ?, duration = ? WHERE id = ?`,
    input.due_date,
    input.due_date,
    ...values(input),
    id,
  );
  return id;
}

/** Enregistre la tâche et ses sous-tâches : modifiées, ajoutées, retirées ou déplacées. */
export async function saveTaskWithSubtasks(
  db: Db,
  id: number | null,
  input: TaskInput,
  subtasks: SubtaskInput[],
  now: number,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    const taskId = await saveTask(db, id, input, now);
    const kept = subtasks.filter((subtask) => subtask.title.trim() !== '');
    const removed = new Set((await listSubtasks(db, taskId)).map((subtask) => subtask.id));
    for (const [position, { id: subtaskId, title, done }] of kept.entries()) {
      // Une sous-tâche garde son identité tant qu'elle n'est pas retirée.
      if (subtaskId !== undefined && removed.delete(subtaskId)) {
        await db.runAsync(
          'UPDATE subtasks SET title = ?, done = ?, position = ? WHERE id = ?',
          title.trim(),
          done ? 1 : 0,
          position,
          subtaskId,
        );
      } else {
        await db.runAsync(
          'INSERT INTO subtasks (task_id, title, done, position) VALUES (?, ?, ?, ?)',
          taskId,
          title.trim(),
          done ? 1 : 0,
          position,
        );
      }
    }
    for (const subtaskId of removed) await db.runAsync('DELETE FROM subtasks WHERE id = ?', subtaskId);
  });
}

/** Coche ou décoche une sous-tâche. La tâche n'est jamais terminée à la place de l'utilisateur. */
export async function setSubtaskDone(db: Db, id: number, done: boolean): Promise<void> {
  await db.runAsync('UPDATE subtasks SET done = ? WHERE id = ?', done ? 1 : 0, id);
}

interface RepeatRow {
  due_date: string | null;
  repeat: SimpleRepeat | null;
  repeat_anchor: string | null;
  next_task_id: number | null;
}

/**
 * Coche ou décoche une tâche. Cocher une tâche répétée crée la suivante ;
 * la décocher retire cette suivante si elle n'est pas encore faite.
 */
export async function setTaskDone(db: Db, id: number, done: boolean, now: number): Promise<void> {
  const today = toDayKey(new Date(now));
  await db.withTransactionAsync(async () => {
    const row = await db.getFirstAsync<RepeatRow>(
      'SELECT due_date, repeat, repeat_anchor, next_task_id FROM tasks WHERE id = ?',
      id,
    );
    if (!row) return;
    await db.runAsync(
      'UPDATE tasks SET completed_at = ?, completed_day = ? WHERE id = ?',
      done ? now : null,
      done ? today : null,
      id,
    );
    if (done && row.repeat && row.due_date) await createNextTask(db, id, row, row.repeat, row.due_date, today, now);
    if (!done && row.next_task_id !== null) {
      const next = await db.getFirstAsync<{ repeat: SimpleRepeat | null }>(
        'SELECT repeat FROM tasks WHERE id = ? AND completed_at IS NULL',
        row.next_task_id,
      );
      if (next) {
        await db.runAsync('DELETE FROM tasks WHERE id = ?', row.next_task_id);
        await db.runAsync('UPDATE tasks SET repeat = ? WHERE id = ?', next.repeat, id);
      }
      await db.runAsync('UPDATE tasks SET next_task_id = NULL WHERE id = ?', id);
    }
  });
}

async function createNextTask(
  db: Db,
  id: number,
  row: RepeatRow,
  repeat: SimpleRepeat,
  dueDate: DayKey,
  today: DayKey,
  now: number,
): Promise<void> {
  // Une tâche faite en retard reprend après aujourd'hui, sans recréer les jours manqués.
  const after = dueDate > today ? dueDate : today;
  const nextDay = occurrenceFrom(row.repeat_anchor ?? dueDate, repeat, addDays(after, 1));
  const { lastInsertRowId: nextId } = await db.runAsync(
    `INSERT INTO tasks (title, notes, priority, due_date, due_time, reminder_minutes, project_id, repeat,
       repeat_anchor, duration, created_at)
     SELECT title, notes, priority, ?, due_time, reminder_minutes, project_id, repeat, repeat_anchor, duration, ?
     FROM tasks WHERE id = ?`,
    nextDay,
    now,
    id,
  );
  await db.runAsync(
    'INSERT INTO subtasks (task_id, title, position) SELECT ?, title, position FROM subtasks WHERE task_id = ?',
    nextId,
    id,
  );
  await db.runAsync('UPDATE tasks SET repeat = NULL, next_task_id = ? WHERE id = ?', nextId, id);
}

/** Change le jour d'une ou plusieurs tâches, sans toucher au reste. */
export async function moveTasks(db: Db, ids: number[], day: DayKey): Promise<void> {
  if (ids.length === 0) return;
  const marks = ids.map(() => '?').join(', ');
  await db.runAsync(`UPDATE tasks SET due_date = ? WHERE id IN (${marks})`, day, ...ids);
}

/** Place d'une tâche dans le temps : de quoi la déplacer, puis tout remettre comme avant. */
export type Placement = Pick<Task, 'id' | 'due_date' | 'due_time' | 'reminder_minutes'>;

/** Change la date, l'heure et le rappel de plusieurs tâches ; renvoie leur place précédente, pour « Annuler ». */
export async function placeTasks(db: Db, placements: Placement[]): Promise<Placement[]> {
  const previous: Placement[] = [];
  await db.withTransactionAsync(async () => {
    for (const { id, due_date, due_time, reminder_minutes } of placements) {
      const saved = await db.getFirstAsync<Placement>(
        'SELECT id, due_date, due_time, reminder_minutes FROM tasks WHERE id = ?',
        id,
      );
      if (!saved) continue;
      previous.push(saved);
      await db.runAsync(
        'UPDATE tasks SET due_date = ?, due_time = ?, reminder_minutes = ? WHERE id = ?',
        due_date,
        due_time,
        due_time ? reminder_minutes : null,
        id,
      );
    }
  });
  return previous;
}

export async function setTaskPriority(db: Db, id: number, priority: Priority): Promise<void> {
  await db.runAsync('UPDATE tasks SET priority = ? WHERE id = ?', priority, id);
}

export async function deleteTask(db: Db, id: number): Promise<void> {
  await db.runAsync('DELETE FROM tasks WHERE id = ?', id);
}
