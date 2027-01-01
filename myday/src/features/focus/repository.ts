import { getSetting, setSetting } from '@/database/settings';
import type { Db } from '@/database/types';
import { addDays, daysBetween, toDayKey, type DayKey } from '@/utils/dates';

import { elapsedMs, endsAt, isFinished, MIN_SESSION_MS, type FocusPhase, type FocusTimer } from './timer';

const TIMER_KEY = 'focus_timer';
const RESULT_KEY = 'focus_result';

/** Dernier minuteur terminé, affiché jusqu'à ce que l'utilisateur choisisse la suite. */
export interface FocusResult {
  phase: FocusPhase;
  seconds: number;
  endedAt: number;
  taskId: number | null;
}

export async function getFocusResult(db: Db): Promise<FocusResult | null> {
  const value = await getSetting(db, RESULT_KEY);
  return value ? (JSON.parse(value) as FocusResult) : null;
}

export async function clearFocusResult(db: Db): Promise<void> {
  await setSetting(db, RESULT_KEY, null);
}

export async function beginTimer(db: Db, timer: FocusTimer): Promise<void> {
  await clearFocusResult(db);
  await storeTimer(db, timer);
}

export interface FocusSession {
  id: number;
  day: string;
  started_at: number;
  duration_seconds: number;
  task_title: string | null;
}

/** Durée de session choisie dans l'onglet Focus, en minutes ; 0 pour une session sans limite. */
export async function getFocusMinutes(db: Db): Promise<number> {
  return Number((await getSetting(db, 'focus_minutes')) ?? 25);
}

export async function getStoredTimer(db: Db): Promise<FocusTimer | null> {
  const value = await getSetting(db, TIMER_KEY);
  return value ? (JSON.parse(value) as FocusTimer) : null;
}

export async function storeTimer(db: Db, timer: FocusTimer | null): Promise<void> {
  await setSetting(db, TIMER_KEY, timer ? JSON.stringify(timer) : null);
}

/**
 * Enregistre une pause ou une reprise faite depuis la notification Android.
 * Sans effet si la session n'est plus celle en cours.
 */
export async function applyTimerChange(
  db: Db,
  { startedAt, runningSince, accumulatedMs }: Pick<FocusTimer, 'startedAt' | 'runningSince' | 'accumulatedMs'>,
): Promise<void> {
  const timer = await getStoredTimer(db);
  if (timer?.startedAt === startedAt) await storeTimer(db, { ...timer, runningSince, accumulatedMs });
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
    const completed = isFinished(timer, now);
    if (seconds > 0 || completed) {
      const result: FocusResult = {
        phase: timer.phase,
        seconds: Math.floor(elapsed / 1000),
        endedAt: now,
        taskId: timer.taskId,
      };
      await setSetting(db, RESULT_KEY, JSON.stringify(result));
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

export async function countSessions(db: Db, day: string): Promise<number> {
  const row = await db.getFirstAsync<{ total: number }>(
    'SELECT COUNT(*) AS total FROM focus_sessions WHERE day = ?',
    day,
  );
  return row?.total ?? 0;
}

export interface FocusDay {
  day: DayKey;
  seconds: number;
  sessions: number;
}

/** Temps et nombre de sessions de chaque jour, de `from` à `to` inclus, jours vides compris. */
export async function getFocusDays(db: Db, from: DayKey, to: DayKey): Promise<FocusDay[]> {
  const rows = await db.getAllAsync<FocusDay>(
    `SELECT day, SUM(duration_seconds) AS seconds, COUNT(*) AS sessions FROM focus_sessions
     WHERE day BETWEEN ? AND ? GROUP BY day`,
    from,
    to,
  );
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => {
    const day = addDays(from, index);
    return byDay.get(day) ?? { day, seconds: 0, sessions: 0 };
  });
}

export interface FocusTotal {
  seconds: number;
  sessions: number;
  /** Jours avec au moins une session. */
  activeDays: number;
}

export const totalFocus = (days: FocusDay[]): FocusTotal =>
  days.reduce(
    (total, day) => ({
      seconds: total.seconds + day.seconds,
      sessions: total.sessions + day.sessions,
      activeDays: total.activeDays + (day.sessions > 0 ? 1 : 0),
    }),
    { seconds: 0, sessions: 0, activeDays: 0 },
  );

/** Jour de la plus ancienne session, ou null s'il n'y en a aucune. */
export async function getFirstFocusDay(db: Db): Promise<DayKey | null> {
  return (await db.getFirstAsync<{ day: DayKey | null }>('SELECT MIN(day) AS day FROM focus_sessions'))?.day ?? null;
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
