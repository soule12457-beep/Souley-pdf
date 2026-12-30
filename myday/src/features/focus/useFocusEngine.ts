import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useMutation, useQuery } from '@/hooks/useData';
import {
  onSoundHeartbeat, playAmbience, playChime, setAmbienceVolume, stopAmbience, updateSoundscape, useSoundscape,
} from '@/services/soundscape';

import { finishTimer, getStoredTimer } from './repository';
import { getSoundSettings } from './sound';
import { endsAt } from './timer';

/**
 * Laisse le temps à la notification de fin de partir : enregistrer la session retire du téléphone
 * les rappels devenus inutiles, dont celui-ci s'il n'est pas encore affiché.
 */
const GRACE_MS = 1500;
/** Au-delà, l'utilisateur rouvre l'application bien après la fin : pas de signal. */
const LATE_MS = 10_000;

/** Session dont la fin a déjà été signalée : une relecture des données ne doit pas la signaler deux fois. */
let signalledFor: number | null = null;

function signalEnd(startedAt: number, withChime: boolean) {
  if (signalledFor === startedAt) return;
  signalledFor = startedAt;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  stopAmbience();
  if (withChime) void playChime('end');
}

/** Fait vivre le minuteur et l'ambiance sonore, quel que soit l'écran ouvert. */
export function useFocusEngine() {
  const timer = useQuery(getStoredTimer);
  const sound = useQuery(getSoundSettings);
  const mutate = useMutation();
  const { preview, stoppedFor } = useSoundscape();

  const chimes = sound !== undefined && sound.enabled && sound.chimes;
  const running = timer != null && timer.phase === 'focus' && timer.runningSince !== null;
  const listening = running ? stoppedFor !== timer.startedAt : preview;
  const ambience = sound?.enabled && listening ? sound.ambience : null;
  const volume = sound?.volume;
  const ready = timer !== undefined && sound !== undefined;

  useEffect(() => {
    if (volume !== undefined) setAmbienceVolume(volume);
  }, [volume]);

  useEffect(() => {
    if (!ready) return;
    if (ambience) void playAmbience(ambience);
    else stopAmbience();
  }, [ready, ambience]);

  // La session prend le relais de l'écoute d'essai, sans coupure.
  useEffect(() => {
    if (running) updateSoundscape({ preview: false });
  }, [running]);

  // Une écoute d'essai n'a pas de raison de continuer une fois l'application quittée.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') updateSoundscape({ preview: false });
    });
    return () => subscription.remove();
  }, []);

  // Enregistre la session arrivée à son terme, même après une réouverture.
  useEffect(() => {
    const end = timer ? endsAt(timer) : null;
    if (!timer || end === null) return;
    let finished = false;
    const check = () => {
      const now = Date.now();
      if (now < end || finished) return;
      if (AppState.currentState === 'active') signalEnd(timer.startedAt, chimes && now < end + LATE_MS);
      if (now < end + GRACE_MS) return;
      finished = true;
      // En arrière-plan, le son garde l'application éveillée : il ne s'arrête qu'une fois la session enregistrée.
      void mutate((db) => finishTimer(db, timer, Date.now())).finally(stopAmbience);
    };
    // Un minuteur JavaScript ne tourne pas en arrière-plan : on vérifie l'horloge, au rythme du son s'il y en a un.
    const interval = setInterval(check, 500);
    const unsubscribe = onSoundHeartbeat(check);
    return () => {
      clearInterval(interval);
      unsubscribe();
    };
  }, [timer, chimes, mutate]);
}
