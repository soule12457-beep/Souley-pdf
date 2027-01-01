import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { runAutoBackup } from '@/services/autoBackup';

import { enqueueWrite, getDataVersion } from './useData';

/** Laisse l'écran d'accueil s'afficher avant d'écrire la première copie. */
const OPENING_DELAY_MS = 3000;

/** Tient la copie du jour à jour : peu après l'ouverture, puis en quittant l'application si quelque chose a changé. */
export function useAutoBackup() {
  const db = useSQLiteContext();
  useEffect(() => {
    let saved: number | null = null;
    const backup = () => {
      const version = getDataVersion();
      if (saved === version) return;
      saved = version;
      // Dans la file des écritures : la copie ne peut pas tomber au milieu d'une modification.
      enqueueWrite(() => runAutoBackup(db, new Date())).catch((error: unknown) => {
        saved = null;
        console.warn('Copie automatique impossible', error);
      });
    };
    const timer = setTimeout(backup, OPENING_DELAY_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') backup();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [db]);
}
