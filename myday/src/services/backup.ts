import { SCHEMA_VERSION } from '@/database/migrations';
import type { Db } from '@/database/types';

/** Tables sauvegardées, les tables liées après celles dont elles dépendent. */
const TABLES = [
  'projects', 'tasks', 'subtasks', 'events', 'event_exceptions', 'habits', 'habit_logs', 'focus_sessions', 'settings',
] as const;

/** Un minuteur en cours n'a pas de sens sur un autre téléphone ou un autre jour. */
const TEMPORARY_SETTINGS = ['focus_timer', 'focus_result'];

type Row = Record<string, string | number | null>;

interface Backup {
  app: 'myday';
  schema: number;
  exportedAt: string;
  tables: Partial<Record<(typeof TABLES)[number], Row[]>>;
}

export class BackupError extends Error {}

export async function createBackup(db: Db, now: Date): Promise<string> {
  const tables: Backup['tables'] = {};
  for (const table of TABLES) {
    const rows = await db.getAllAsync<Row>(`SELECT * FROM ${table}`);
    tables[table] = table === 'settings' ? rows.filter((row) => !TEMPORARY_SETTINGS.includes(String(row.key))) : rows;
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

/** Remplace toutes les données par celles de la sauvegarde ; en cas d'erreur, rien n'est modifié. */
export async function restoreBackup(db: Db, backup: Backup): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const table of [...TABLES].reverse()) await db.runAsync(`DELETE FROM ${table}`);
    for (const table of TABLES) {
      const columns = (await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`)).map((row) => row.name);
      for (const row of backup.tables[table] ?? []) {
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
