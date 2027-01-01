import { usePreventRemove, useRouter } from 'expo-router';
import { useState } from 'react';

import { confirmAction } from '@/components/Overlays';
import type { Db } from '@/database/types';

import { useMutation } from './useData';

/**
 * Enregistre puis ferme le formulaire. `busy` évite d'enregistrer deux fois.
 * Quitter un formulaire modifié (`dirty`) demande une confirmation.
 */
export function useFormActions(dirty: boolean) {
  const router = useRouter();
  const mutate = useMutation();
  const [busy, setBusy] = useState(false);
  const [abandoned, setAbandoned] = useState(false);

  const allowLeaving = usePreventRemove(dirty && !abandoned, ({ repeat }) => {
    // Fermeture déclenchée par l'enregistrement lui-même.
    if (busy) return;
    confirmAction({
      title: 'Abandonner les modifications ?',
      message: 'Ce que tu as saisi ne sera pas enregistré.',
      confirmLabel: 'Abandonner',
      cancelLabel: 'Continuer',
      onConfirm: () => {
        setAbandoned(true);
        repeat();
      },
    });
  });

  const submit = async (write: (db: Db) => Promise<unknown>, close: () => void = () => router.back()) => {
    if (busy) return;
    setBusy(true);
    if (await mutate(write)) {
      setAbandoned(true);
      allowLeaving();
      close();
    } else {
      setBusy(false);
    }
  };

  return { busy, submit };
}
