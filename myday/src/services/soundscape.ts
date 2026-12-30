import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { ambienceOf, type AmbienceId } from '@/features/focus/sound';

/**
 * Lecture des sons du mode Focus. Le son accompagne le minuteur sans jamais le commander :
 * toute erreur est signalée ici et s'arrête ici.
 */
const SOURCES: Record<AmbienceId, number> = {
  rain: require('../../assets/sounds/pluie.m4a') as number,
  white: require('../../assets/sounds/bruit_blanc.m4a') as number,
  fan: require('../../assets/sounds/ventilateur.m4a') as number,
  nature: require('../../assets/sounds/nature.m4a') as number,
  library: require('../../assets/sounds/bibliotheque.m4a') as number,
};
const CHIMES = {
  start: require('../../assets/sounds/focus_debut.wav') as number,
  end: require('../../assets/sounds/focus_fin.wav') as number,
};
const CHIME_VOLUME = 0.7;
const FADE_STEP_MS = 40;
const FADE_STEPS = 14;

interface Soundscape {
  /** Vrai quand l'ambiance s'entend vraiment, même si elle a été coupée depuis la notification Android. */
  playing: boolean;
  /** Écoute d'essai, hors session. */
  preview: boolean;
  /** Session (son instant de départ) pour laquelle l'utilisateur a arrêté le son. */
  stoppedFor: number | null;
  failed: boolean;
}

let state: Soundscape = { playing: false, preview: false, stoppedFor: null, failed: false };
const listeners = new Set<() => void>();
const heartbeats = new Set<() => void>();

export function updateSoundscape(changes: Partial<Soundscape>) {
  if (Object.entries(changes).every(([key, value]) => state[key as keyof Soundscape] === value)) return;
  state = { ...state, ...changes };
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useSoundscape = () => useSyncExternalStore(subscribe, () => state);

/**
 * Appelle `beat` chaque seconde tant qu'une ambiance joue, y compris en arrière-plan,
 * où les minuteurs JavaScript sont arrêtés par Android.
 */
export function onSoundHeartbeat(beat: () => void): () => void {
  heartbeats.add(beat);
  return () => {
    heartbeats.delete(beat);
  };
}

let player: AudioPlayer | null = null;
let loaded: AmbienceId | null = null;
let wanted: AmbienceId | null = null;
let volume = 0;
let request = 0;
let fade: ReturnType<typeof setInterval> | undefined;

const fail = (error: unknown) => {
  console.warn('Son indisponible', error);
  updateSoundscape({ failed: true, playing: false });
};

/** Une ambiance remplace la musique en cours ; un signal seul s'y ajoute et respecte le mode silencieux. */
const applyMode = () =>
  setAudioModeAsync({
    playsInSilentMode: wanted !== null,
    shouldPlayInBackground: true,
    interruptionMode: wanted !== null ? 'doNotMix' : 'mixWithOthers',
  });

function load(id: AmbienceId): AudioPlayer {
  if (!player) {
    player = createAudioPlayer(SOURCES[id], { updateInterval: 1000 });
    player.addListener('playbackStatusUpdate', (status) => {
      if (status.error) fail(status.error);
      else updateSoundscape({ playing: status.playing && wanted !== null });
      heartbeats.forEach((beat) => beat());
    });
  } else if (loaded !== id) {
    player.replace(SOURCES[id]);
  }
  player.loop = true;
  loaded = id;
  return player;
}

/** Passe progressivement d'un volume à l'autre. En arrière-plan, où rien ne cadence le fondu, il est immédiat. */
function fadeTo(target: AudioPlayer, from: number, to: () => number, done?: () => void) {
  clearInterval(fade);
  if (AppState.currentState !== 'active') {
    target.volume = to();
    done?.();
    return;
  }
  let step = 0;
  target.volume = from;
  fade = setInterval(() => {
    step += 1;
    target.volume = from + (to() - from) * (step / FADE_STEPS);
    if (step < FADE_STEPS) return;
    clearInterval(fade);
    done?.();
  }, FADE_STEP_MS);
}

/** Volume de 0 à 100. L'oreille perçoit mal les écarts à fort volume : la courbe au carré les répartit mieux. */
export function setAmbienceVolume(percent: number) {
  volume = (percent / 100) ** 2;
  if (player && wanted !== null) {
    clearInterval(fade);
    player.volume = volume;
  }
}

export async function playAmbience(id: AmbienceId): Promise<void> {
  if (wanted === id && state.playing) return;
  wanted = id;
  const current = ++request;
  try {
    await applyMode();
    if (current !== request) return;
    const target = load(id);
    updateSoundscape({ failed: false });
    fadeTo(target, 0, () => volume);
    target.play();
    // Sans cette notification de lecture, Android coupe le son après quelques minutes en arrière-plan.
    target.setActiveForLockScreen(true, { title: ambienceOf(id)!.label, artist: 'MyDay · Ambiance Focus' });
  } catch (error) {
    fail(error);
  }
}

export function stopAmbience() {
  if (wanted === null) return;
  wanted = null;
  request += 1;
  updateSoundscape({ playing: false });
  const target = player;
  if (!target) return;
  try {
    fadeTo(target, target.volume, () => 0, () => {
      target.pause();
      target.clearLockScreenControls();
    });
  } catch (error) {
    fail(error);
  }
}

export async function playChime(kind: keyof typeof CHIMES): Promise<void> {
  try {
    await applyMode();
    const chime = createAudioPlayer(CHIMES[kind]);
    chime.volume = CHIME_VOLUME;
    // Libéré dès la fin : Android le compterait sinon comme un second lecteur, en concurrence avec l'ambiance.
    chime.addListener('playbackStatusUpdate', (status) => {
      if (!status.didJustFinish && !status.error) return;
      chime.remove();
      chime.release();
    });
    chime.play();
  } catch (error) {
    // Un signal manqué ne mérite pas d'alerte.
    console.warn('Signal non joué', error);
  }
}
