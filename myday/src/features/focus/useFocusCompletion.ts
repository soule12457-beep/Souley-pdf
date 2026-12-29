import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';

import { useMutation, useQuery } from '@/hooks/useData';

import { finishTimer, getStoredTimer } from './repository';
import { endsAt } from './timer';

/**
 * Laisse le temps à la notification de fin de partir : enregistrer la session retire du téléphone
 * les rappels devenus inutiles, dont celui-ci s'il n'est pas encore affiché.
 */
const GRACE_MS = 1500;

/** Enregistre la session arrivée à son terme, quel que soit l'écran ouvert ou après une réouverture. */
export function useFocusCompletion() {
  const timer = useQuery(getStoredTimer);
  const mutate = useMutation();

  useEffect(() => {
    const end = timer ? endsAt(timer) : null;
    if (!timer || end === null) return;
    // Un minuteur JavaScript ne tourne pas en arrière-plan : on vérifie donc l'horloge régulièrement.
    const interval = setInterval(() => {
      if (Date.now() < end + GRACE_MS) return;
      clearInterval(interval);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      void mutate((db) => finishTimer(db, timer, Date.now()));
    }, 500);
    return () => clearInterval(interval);
  }, [timer, mutate]);
}
