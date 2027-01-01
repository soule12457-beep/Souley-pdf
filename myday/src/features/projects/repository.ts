import type { Db } from '@/database/types';

export interface Project {
  id: number;
  name: string;
  description: string;
  color: string;
  due_date: string | null;
  completed_at: number | null;
  total_tasks: number;
  done_tasks: number;
}

export type ProjectInput = Pick<Project, 'name' | 'description' | 'color' | 'due_date'>;

const SELECT = `SELECT p.id, p.name, p.description, p.color, p.due_date, p.completed_at,
  COUNT(t.id) AS total_tasks, COUNT(t.completed_at) AS done_tasks
  FROM projects p LEFT JOIN tasks t ON t.project_id = p.id`;

/** Projets en cours d'abord, puis les projets terminés. */
export function listProjects(db: Db): Promise<Project[]> {
  return db.getAllAsync<Project>(
    `${SELECT} GROUP BY p.id ORDER BY p.completed_at IS NOT NULL, p.due_date IS NULL, p.due_date, p.id DESC`,
  );
}

export function getProject(db: Db, id: number): Promise<Project | null> {
  return db.getFirstAsync<Project>(`${SELECT} WHERE p.id = ? GROUP BY p.id`, id);
}

export async function saveProject(db: Db, id: number | null, input: ProjectInput, now: number): Promise<void> {
  const values = [input.name.trim(), input.description.trim(), input.color, input.due_date];
  if (id === null) {
    await db.runAsync(
      'INSERT INTO projects (name, description, color, due_date, created_at) VALUES (?, ?, ?, ?, ?)',
      ...values,
      now,
    );
  } else {
    await db.runAsync(
      'UPDATE projects SET name = ?, description = ?, color = ?, due_date = ? WHERE id = ?',
      ...values,
      id,
    );
  }
}

export async function setProjectDone(db: Db, id: number, done: boolean, now: number): Promise<void> {
  await db.runAsync('UPDATE projects SET completed_at = ? WHERE id = ?', done ? now : null, id);
}

/** Supprime le projet ; ses tâches sont conservées, sans projet. */
export async function deleteProject(db: Db, id: number): Promise<void> {
  await db.runAsync('DELETE FROM projects WHERE id = ?', id);
}
