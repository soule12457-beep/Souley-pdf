import { getSetting, setSetting } from '@/database/settings';
import type { Db } from '@/database/types';
import { toDayKey } from '@/utils/dates';

import { elapsedMs, endsAt, isFinished, MIN_SESSION_MS, type FocusTimer } from './timer';

const TIMER_KEY = 'focus_timer';

export interface FocusSession {
  id: number;
  day: string;
  started_at: number;
  duration_seconds: number;
  task_title: string | null;
}

export async function getStoredTimer(db: Db): Promise<FocusTimer | null> {
  const value = await getSetting(db, TIMER_KEY);
  return value ? (JSON.parse(value) as FocusTimer) : null;
}

export async function storeTimer(db: Db, timer: FocusTimer | null): Promise<void> {
  await setSetting(db, TIMER_KEY, timer ? JSON.stringify(timer) : null);
}

/**
 * Termine le minuteur et enregistre la session si elle est assez longue.
 * Renvoie la durée enregistrée en secondes (0 si rien n'a été enregistré).
 */
export async function finishTimer(db: Db, timer: FocusTimer, now: number): Promise<number> {
  const elapsed = elapsedMs(timer, now);
  const seconds = timer.phase === 'focus' && elapsed >= MIN_SESSION_MS ? Math.floor(elapsed / 1000) : 0;
  await db.withTransactionAsync(async () => {
    // Le minuteur peut déjà avoir été terminé ailleurs : ne jamais compter une session deux fois.
    const stored = await getStoredTimer(db);
    if (stored?.startedAt !== timer.startedAt) return;
    if (seconds > 0) {
      const endedAt = isFinished(timer, now) ? endsAt(timer)! : now;
      await db.runAsync(
        `INSERT INTO focus_sessions (day, started_at, ended_at, duration_seconds, task_id)
         VALUES (?, ?, ?, ?, (SELECT id FROM tasks WHERE id = ?))`,
        toDayKey(new Date(timer.startedAt)),
        timer.startedAt,
        endedAt,
        seconds,
        timer.taskId,
      );
    }
    await storeTimer(db, null);
  });
  return seconds;
}

export async function getFocusSeconds(db: Db, day: string): Promise<number> {
  const row = await db.getFirstAsync<{ total: number }>(
    'SELECT COALESCE(SUM(duration_seconds), 0) AS total FROM focus_sessions WHERE day = ?',
    day,
  );
  return row?.total ?? 0;
}

export function listRecentSessions(db: Db, limit: number): Promise<FocusSession[]> {
  return db.getAllAsync<FocusSession>(
    `SELECT s.id, s.day, s.started_at, s.duration_seconds, t.title AS task_title
     FROM focus_sessions s LEFT JOIN tasks t ON t.id = s.task_id
     ORDER BY s.started_at DESC LIMIT ?`,
    limit,
  );
}

export async function deleteSession(db: Db, id: number): Promise<void> {
  await db.runAsync('DELETE FROM focus_sessions WHERE id = ?', id);
}
