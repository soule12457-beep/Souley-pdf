import type { Db } from '@/database/types';

export type SearchKind = 'task' | 'event' | 'project' | 'habit';

export interface SearchResult {
  kind: SearchKind;
  id: number;
  title: string;
  detail: string | null;
  color: string | null;
  done: number;
}

/** Élément de l'index : son texte est déjà prêt à être comparé. */
export interface SearchEntry extends SearchResult {
  content: string;
}

/** Texte sans majuscules ni accents, pour que « ecole » trouve « École ». */
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Tout ce qui peut être trouvé : titres, descriptions, sous-tâches et lieux. Lu une seule fois à l'ouverture
 * de la recherche. SQLite ne sait pas ignorer les accents : la comparaison se fait donc en mémoire.
 */
export async function loadSearchIndex(db: Db): Promise<SearchEntry[]> {
  const rows = await db.getAllAsync<SearchEntry>(
    `SELECT 'task' AS kind, id, title, due_date AS detail, NULL AS color, completed_at IS NOT NULL AS done,
       title || ' ' || notes || ' ' || COALESCE((SELECT group_concat(s.title, ' ') FROM subtasks s WHERE s.task_id = tasks.id), '')
         AS content, COALESCE(due_date, '') AS sort FROM tasks
     UNION ALL SELECT 'event', id, title, day, color, 0, title || ' ' || location || ' ' || notes, day FROM events
     UNION ALL SELECT 'project', id, name, NULL, color, completed_at IS NOT NULL, name || ' ' || description, '' FROM projects
     UNION ALL SELECT 'habit', id, name, NULL, color, 0, name, '' FROM habits
     ORDER BY done, sort DESC, id DESC`,
  );
  return rows.map((row) => ({ ...row, content: normalize(row.content) }));
}

/** Éléments qui contiennent tous les mots saisis. */
export function searchIn(index: SearchEntry[], text: string): SearchEntry[] {
  const words = normalize(text).split(/\s+/).filter(Boolean);
  return words.length === 0 ? [] : index.filter(({ content }) => words.every((word) => content.includes(word)));
}

export const search = async (db: Db, text: string): Promise<SearchResult[]> => searchIn(await loadSearchIndex(db), text);
