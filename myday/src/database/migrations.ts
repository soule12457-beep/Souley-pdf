import type { Db } from './types';

/**
 * Migrations appliquées dans l'ordre ; PRAGMA user_version retient la dernière passée.
 * Ne jamais modifier une migration déjà publiée : en ajouter une nouvelle à la fin.
 */
const migrations: string[] = [
  `
  CREATE TABLE projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL,
    due_date TEXT,
    completed_at INTEGER,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    priority INTEGER NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 2),
    due_date TEXT,
    due_time TEXT,
    reminder_minutes INTEGER,
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    completed_at INTEGER,
    completed_day TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX idx_tasks_due ON tasks(due_date);
  CREATE INDEX idx_tasks_project ON tasks(project_id);
  CREATE INDEX idx_tasks_completed_day ON tasks(completed_day);

  CREATE TABLE events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL,
    day TEXT NOT NULL,
    start_time TEXT,
    end_time TEXT,
    reminder_minutes INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX idx_events_day ON events(day);

  CREATE TABLE habits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    icon TEXT NOT NULL,
    color TEXT NOT NULL,
    weekdays TEXT NOT NULL,
    reminder_time TEXT,
    start_day TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE habit_logs (
    habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    PRIMARY KEY (habit_id, day)
  ) WITHOUT ROWID;
  CREATE INDEX idx_habit_logs_day ON habit_logs(day);

  CREATE TABLE focus_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER NOT NULL,
    duration_seconds INTEGER NOT NULL,
    task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL
  );
  CREATE INDEX idx_focus_day ON focus_sessions(day);

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  ) WITHOUT ROWID;
  `,

  // 2.0 : répétitions, sous-tâches, exceptions d'une série d'événements.
  `
  ALTER TABLE tasks ADD COLUMN repeat TEXT;
  ALTER TABLE tasks ADD COLUMN repeat_anchor TEXT;
  ALTER TABLE tasks ADD COLUMN next_task_id INTEGER;

  CREATE TABLE subtasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL
  );
  CREATE INDEX idx_subtasks_task ON subtasks(task_id);

  ALTER TABLE events ADD COLUMN repeat TEXT;
  ALTER TABLE events ADD COLUMN repeat_until TEXT;
  CREATE TABLE event_exceptions (
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    PRIMARY KEY (event_id, day)
  ) WITHOUT ROWID;
  `,

  // 2.5 : `events.repeat` accepte des jours choisis ('days:1010000'). La structure ne change pas, mais le
  // nouveau numéro empêche une version plus ancienne de restaurer une sauvegarde qu'elle ne saurait pas lire.
  'SELECT 1;',

  // 2.6 : couleur choisie pour un événement (NULL : l'accent du thème) et durée estimée d'une tâche, en minutes.
  // L'ancienne colonne `events.color` n'est plus montrée depuis la 2.5 : elle reste intacte.
  `
  ALTER TABLE events ADD COLUMN tone TEXT;
  ALTER TABLE tasks ADD COLUMN duration INTEGER;
  `,
];

/** Version actuelle de la structure, inscrite dans les sauvegardes. */
export const SCHEMA_VERSION = migrations.length;

export async function migrate(db: Db, target = migrations.length): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;

  for (let version = current; version < target; version += 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(migrations[version]!);
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
