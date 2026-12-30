import type { Db } from '@/database/types';

export interface SearchResult {
  kind: 'task' | 'event' | 'project' | 'habit';
  id: number;
  title: string;
  detail: string | null;
  color: string | null;
  done: number;
}

/** Texte sans majuscules ni accents, pour que « ecole » trouve « École ». */
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const MAX_RESULTS = 50;

/** Cherche tous les mots saisis dans les titres, les descriptions, les sous-tâches et les lieux. */
export async function search(db: Db, text: string): Promise<SearchResult[]> {
  const words = normalize(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  // SQLite ne sait pas ignorer les accents : le filtre se fait ici, sur des données locales peu volumineuses.
  const rows = await db.getAllAsync<SearchResult & { content: string }>(
    `SELECT 'task' AS kind, id, title, due_date AS detail, NULL AS color, completed_at IS NOT NULL AS done,
       title || ' ' || notes || ' ' || COALESCE((SELECT group_concat(s.title, ' ') FROM subtasks s WHERE s.task_id = tasks.id), '')
         AS content, COALESCE(due_date, '') AS sort FROM tasks
     UNION ALL SELECT 'event', id, title, day, color, 0, title || ' ' || location || ' ' || notes, day FROM events
     UNION ALL SELECT 'project', id, name, NULL, color, completed_at IS NOT NULL, name || ' ' || description, '' FROM projects
     UNION ALL SELECT 'habit', id, name, NULL, color, 0, name, '' FROM habits
     ORDER BY done, sort DESC, id DESC`,
  );
  return rows
    .filter((row) => {
      const content = normalize(row.content);
      return words.every((word) => content.includes(word));
    })
    .slice(0, MAX_RESULTS);
}
