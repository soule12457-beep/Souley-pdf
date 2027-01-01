import type { Priority, Task } from './repository';

export type TaskSort = 'date' | 'priority';

/** `project` : null = tous, 0 = sans projet, sinon l'identifiant. */
export interface TaskCriteria {
  minPriority: Priority;
  project: number | null;
  sort: TaskSort;
}

export const NO_CRITERIA: TaskCriteria = { minPriority: 0, project: null, sort: 'date' };

/** Le tri ne cache rien : il ne compte pas comme un filtre. */
export const isFiltering = ({ minPriority, project }: TaskCriteria) => minPriority > 0 || project !== null;

/** Filtre puis trie. Le tri est stable : à priorité égale, l'ordre des dates est gardé. */
export function applyCriteria(tasks: Task[], { minPriority, project, sort }: TaskCriteria): Task[] {
  const kept = tasks.filter(
    (task) => task.priority >= minPriority && (project === null || (task.project_id ?? 0) === project),
  );
  return sort === 'priority' ? kept.sort((a, b) => b.priority - a.priority) : kept;
}
