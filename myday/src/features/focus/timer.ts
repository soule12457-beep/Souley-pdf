/**
 * Minuteur Focus. Le temps est calculé à partir de l'horloge, jamais compté seconde par seconde :
 * il reste donc juste si l'application passe en arrière-plan ou est fermée.
 */
export type FocusPhase = 'focus' | 'break';

export interface FocusTimer {
  phase: FocusPhase;
  /** Durée prévue, ou null en mode libre (chronomètre sans limite). */
  plannedMs: number | null;
  startedAt: number;
  /** Instant de la dernière reprise, ou null si le minuteur est en pause. */
  runningSince: number | null;
  /** Temps déjà écoulé avant la dernière reprise. */
  accumulatedMs: number;
  taskId: number | null;
}

/** Une session arrêtée avant cette durée n'est pas enregistrée. */
export const MIN_SESSION_MS = 60_000;

export function startTimer(
  phase: FocusPhase,
  plannedMs: number | null,
  taskId: number | null,
  now: number,
): FocusTimer {
  return { phase, plannedMs, taskId, startedAt: now, runningSince: now, accumulatedMs: 0 };
}

export function elapsedMs(timer: FocusTimer, now: number): number {
  const running = timer.runningSince === null ? 0 : Math.max(0, now - timer.runningSince);
  const total = timer.accumulatedMs + running;
  return timer.plannedMs === null ? total : Math.min(total, timer.plannedMs);
}

/** Instant prévu de la fin, ou null en pause et en mode libre. */
export function endsAt(timer: FocusTimer): number | null {
  if (timer.plannedMs === null || timer.runningSince === null) return null;
  return timer.runningSince + timer.plannedMs - timer.accumulatedMs;
}

export function isFinished(timer: FocusTimer, now: number): boolean {
  const end = endsAt(timer);
  return end !== null && now >= end;
}

export function pauseTimer(timer: FocusTimer, now: number): FocusTimer {
  return { ...timer, accumulatedMs: elapsedMs(timer, now), runningSince: null };
}

export function resumeTimer(timer: FocusTimer, now: number): FocusTimer {
  return timer.runningSince === null ? { ...timer, runningSince: now } : timer;
}
