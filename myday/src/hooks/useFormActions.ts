import { useRouter } from 'expo-router';
import { useState } from 'react';

import type { Db } from '@/database/types';

import { useMutation } from './useData';

/** Enregistre puis ferme le formulaire. `busy` évite d'enregistrer deux fois. */
export function useFormActions() {
  const router = useRouter();
  const mutate = useMutation();
  const [busy, setBusy] = useState(false);

  const submit = async (write: (db: Db) => Promise<unknown>, close: () => void = () => router.back()) => {
    if (busy) return;
    setBusy(true);
    if (await mutate(write)) close();
    else setBusy(false);
  };

  return { busy, submit };
}
