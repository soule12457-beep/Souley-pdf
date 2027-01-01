import { requireOptionalNativeModule, type NativeModule } from 'expo';

import type { Db } from '@/database/types';
import { applyTimerChange } from '@/features/focus/repository';
import type { FocusTimer } from '@/features/focus/timer';

/** État échangé avec le module Android `modules/live-timer`, en JSON. */
interface LiveState extends Pick<FocusTimer, 'startedAt' | 'plannedMs' | 'runningSince' | 'accumulatedMs'> {
  isBreak: boolean;
  /** Signal sonore à la fin. */
  chime: boolean;
}

/** Affichage du compte à rebours dans la barre d'état, que l'utilisateur peut interdire. */
export type ChipStatus = 'allowed' | 'blocked';

declare class LiveTimerModule extends NativeModule<{ onChange: () => void }> {
  show(state: string): void;
  clear(): void;
  getChange(): string | null;
  confirmChange(change: string): void;
  getChipStatus(): ChipStatus | 'unsupported';
  openChipSettings(): void;
}

// Absent de l'aperçu web et des tests.
const native = requireOptionalNativeModule<LiveTimerModule>('LiveTimer');

/**
 * Donne le minuteur à Android, qui programme la notification de fin et affiche le temps restant
 * seulement quand l'application n'est pas à l'écran ; `null` le retire.
 */
export function showLiveTimer(timer: FocusTimer | null, chime: boolean) {
  if (!native) return;
  try {
    if (!timer) {
      native.clear();
      return;
    }
    const { startedAt, phase, plannedMs, runningSince, accumulatedMs } = timer;
    const state: LiveState = { startedAt, isBreak: phase === 'break', plannedMs, runningSince, accumulatedMs, chime };
    native.show(JSON.stringify(state));
  } catch (error) {
    // Le minuteur de l'application n'en dépend pas.
    console.warn('Minuteur non affiché par Android', error);
  }
}

/** Vrai si une pause ou une reprise faite depuis la notification reste à enregistrer. */
export const hasLiveChange = () => Boolean(native?.getChange());

/** Enregistre la pause ou la reprise faite depuis la notification. */
export async function applyLiveChange(db: Db): Promise<void> {
  const change = native?.getChange();
  if (!native || !change) return;
  await applyTimerChange(db, JSON.parse(change) as LiveState);
  native.confirmChange(change);
}

/** Prévient d'une pause, d'une reprise ou d'une fin venue d'Android, même en arrière-plan. */
export function onLiveChange(listener: () => void): () => void {
  const subscription = native?.addListener('onChange', listener);
  return () => subscription?.remove();
}

/** `null` si ce téléphone n'a pas cet affichage (avant Android 16). */
export function getChipStatus(): ChipStatus | null {
  const status = native?.getChipStatus() ?? 'unsupported';
  return status === 'unsupported' ? null : status;
}

export const openChipSettings = () => native?.openChipSettings();
