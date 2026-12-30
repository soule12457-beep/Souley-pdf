import type { IconName } from '@/components/Icon';
import { getSetting, setSetting } from '@/database/settings';
import type { Db } from '@/database/types';

export type AmbienceId = 'rain' | 'white' | 'fan' | 'nature' | 'library';

/** Ambiances proposées. Les sons sont fabriqués par `scripts/make_sounds.py`. */
export const AMBIENCES: readonly { id: AmbienceId; label: string; icon: IconName }[] = [
  { id: 'rain', label: 'Pluie', icon: 'cloud-rain' },
  { id: 'white', label: 'Bruit blanc', icon: 'audio-lines' },
  { id: 'fan', label: 'Ventilateur', icon: 'fan' },
  { id: 'nature', label: 'Nature', icon: 'trees' },
  { id: 'library', label: 'Bibliothèque', icon: 'library' },
];

export const ambienceOf = (id: AmbienceId | null) => AMBIENCES.find((item) => item.id === id) ?? null;

export interface SoundSettings {
  /** Faux : aucun son du module Focus, ni ambiance ni signal. */
  enabled: boolean;
  ambience: AmbienceId | null;
  /** De 0 à 100. */
  volume: number;
  /** Petits signaux de début et de fin. */
  chimes: boolean;
}

export const DEFAULT_SOUND: SoundSettings = { enabled: true, ambience: null, volume: 60, chimes: true };

const KEY = 'focus_sound';

/** Réglages du son. Une valeur absente ou illisible reprend sa valeur par défaut. */
export async function getSoundSettings(db: Db): Promise<SoundSettings> {
  const saved = await getSetting(db, KEY);
  if (!saved) return DEFAULT_SOUND;
  try {
    const value = JSON.parse(saved) as Partial<SoundSettings>;
    return {
      enabled: value.enabled !== false,
      ambience: ambienceOf(value.ambience ?? null)?.id ?? null,
      volume: typeof value.volume === 'number' ? Math.min(100, Math.max(0, value.volume)) : DEFAULT_SOUND.volume,
      chimes: value.chimes !== false,
    };
  } catch {
    return DEFAULT_SOUND;
  }
}

export async function saveSoundSettings(db: Db, changes: Partial<SoundSettings>): Promise<void> {
  await setSetting(db, KEY, JSON.stringify({ ...(await getSoundSettings(db)), ...changes }));
}
