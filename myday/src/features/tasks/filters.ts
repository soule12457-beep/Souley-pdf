import type { Priority, Task } from './repository';

/** `project` : null = tous, 0 = sans projet, sinon l'identifiant. */
export interface TaskCriteria {
  minPriority: Priority;
  project: number | null;
}

export const NO_CRITERIA: TaskCriteria = { minPriority: 0, project: null };

export const isFiltering = ({ minPriority, project }: TaskCriteria) => minPriority > 0 || project !== null;

export function applyCriteria(tasks: Task[], { minPriority, project }: TaskCriteria): Task[] {
  return tasks.filter(
    (task) => task.priority >= minPriority && (project === null || (task.project_id ?? 0) === project),
  );
}
