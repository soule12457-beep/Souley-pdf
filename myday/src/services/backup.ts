import { SCHEMA_VERSION } from '@/database/migrations';
import type { Db } from '@/database/types';
import { plural } from '@/utils/dates';

/** Tables sauvegardées, les tables liées après celles dont elles dépendent. */
const TABLES = [
  'projects', 'tasks', 'subtasks', 'events', 'event_exceptions', 'habits', 'habit_logs', 'focus_sessions', 'settings',
] as const;

/** Ce qui n'a de sens que sur ce téléphone, maintenant : minuteur, rappels reportés, état des sauvegardes. */
const LOCAL_SETTINGS = ['organize_refused', 'focus_timer', 'focus_result', 'snoozed', 'backup_folder', 'last_export'];

type Row = Record<string, string | number | null>;

interface Backup {
  app: 'myday';
  schema: number;
  exportedAt: string;
  tables: Partial<Record<(typeof TABLES)[number], Row[]>>;
}

/** Réglages de ce téléphone gardés lors d'une restauration : elle ne doit pas couper les sauvegardes. */
const KEPT_SETTINGS = ['backup_folder', 'last_export'];

export class BackupError extends Error {}

export async function createBackup(db: Db, now: Date): Promise<string> {
  const tables: Backup['tables'] = {};
  for (const table of TABLES) {
    const rows = await db.getAllAsync<Row>(`SELECT * FROM ${table}`);
    tables[table] = table === 'settings' ? rows.filter((row) => !LOCAL_SETTINGS.includes(String(row.key))) : rows;
  }
  const backup: Backup = { app: 'myday', schema: SCHEMA_VERSION, exportedAt: now.toISOString(), tables };
  return JSON.stringify(backup);
}

/** Vérifie que le fichier est bien une sauvegarde MyDay lisible par cette version. */
export function parseBackup(content: string): Backup {
  let data: Partial<Backup> | null;
  try {
    data = JSON.parse(content) as Partial<Backup> | null;
  } catch {
    throw new BackupError("Ce fichier n'est pas une sauvegarde MyDay.");
  }
  const isRow = (row: unknown) => typeof row === 'object' && row !== null && !Array.isArray(row);
  if (data?.app !== 'myday' || typeof data.schema !== 'number' || !isRow(data.tables)) {
    throw new BackupError("Ce fichier n'est pas une sauvegarde MyDay.");
  }
  if (data.schema > SCHEMA_VERSION) {
    throw new BackupError('Cette sauvegarde vient d’une version plus récente de MyDay. Mets l’application à jour.');
  }
  for (const table of TABLES) {
    const rows: unknown = data.tables![table] ?? [];
    if (!Array.isArray(rows) || !rows.every(isRow)) throw new BackupError('Cette sauvegarde est abîmée.');
  }
  return data as Backup;
}

/** Contenu d'une sauvegarde en une phrase : « 12 tâches, 3 événements ». */
export function describeBackup({ tables }: Backup): string {
  const count = (table: (typeof TABLES)[number]) => tables[table]?.length ?? 0;
  const parts = [
    [count('tasks'), 'tâche'],
    [count('events'), 'événement'],
    [count('habits'), 'habitude'],
    [count('projects'), 'projet'],
    [count('focus_sessions'), 'session Focus', 'sessions Focus'],
  ] as [number, string, string?][];
  const present = parts.filter(([total]) => total > 0).map(([total, one, many]) => plural(total, one, many));
  return present.length > 0 ? present.join(', ') : 'aucun élément';
}

/** Vrai s'il n'y a rien à sauvegarder : une application vide ne doit jamais remplacer une vraie sauvegarde. */
export async function isEmptyDatabase(db: Db): Promise<boolean> {
  for (const table of ['tasks', 'events', 'habits', 'projects', 'focus_sessions']) {
    if (await db.getFirstAsync(`SELECT 1 FROM ${table} LIMIT 1`)) return false;
  }
  return true;
}

/** Remplace toutes les données par celles de la sauvegarde ; en cas d'erreur, rien n'est modifié. */
export async function restoreBackup(db: Db, backup: Backup): Promise<void> {
  await db.withTransactionAsync(async () => {
    const kept = `key IN (${KEPT_SETTINGS.map((key) => `'${key}'`).join(', ')})`;
    for (const table of [...TABLES].reverse()) {
      await db.runAsync(`DELETE FROM ${table}${table === 'settings' ? ` WHERE NOT ${kept}` : ''}`);
    }
    for (const table of TABLES) {
      const columns = (await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`)).map((row) => row.name);
      for (const row of backup.tables[table] ?? []) {
        if (table === 'settings' && LOCAL_SETTINGS.includes(String(row.key))) continue;
        // Seules les colonnes connues sont lues : le contenu du fichier ne peut pas modifier la requête.
        const used = columns.filter((column) => row[column] !== undefined);
        await db.runAsync(
          `INSERT INTO ${table} (${used.join(', ')}) VALUES (${used.map(() => '?').join(', ')})`,
          ...used.map((column) => row[column]!),
        );
      }
    }
  });
}
