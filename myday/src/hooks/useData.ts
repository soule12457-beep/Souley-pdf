import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { showToast } from '@/components/Overlays';
import type { Db } from '@/database/types';
import { syncReminders } from '@/services/notifications';

// Un simple compteur : chaque écriture l'incrémente et toutes les lectures affichées se rafraîchissent.
let version = 0;
const listeners = new Set<() => void>();

export function notifyDataChanged() {
  version += 1;
  listeners.forEach((listener) => listener());
}

/** Change à chaque écriture : permet de savoir si une sauvegarde est encore à jour. */
export const getDataVersion = () => version;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

type Arg = string | number | boolean | null;

/**
 * Exécute une lecture SQLite et la relance après chaque modification des données.
 * Renvoie `undefined` pendant le premier chargement. Une erreur remonte à l'écran d'erreur.
 */
export function useQuery<A extends Arg[], T>(
  query: (db: Db, ...args: A) => Promise<T>,
  ...args: A
): T | undefined {
  const db = useSQLiteContext();
  const dataVersion = useSyncExternalStore(subscribe, () => version);
  const [state, setState] = useState<{ data?: T; error?: unknown }>({});
  const argsKey = JSON.stringify(args);

  useEffect(() => {
    let active = true;
    query(db, ...(JSON.parse(argsKey) as A)).then(
      (data) => active && setState({ data }),
      (error: unknown) => active && setState({ error }),
    );
    return () => {
      active = false;
    };
  }, [db, query, argsKey, dataVersion]);

  if (state.error) throw state.error;
  return state.data;
}

let writes: Promise<unknown> = Promise.resolve();

/** Les écritures passent une par une : SQLite refuse deux transactions en même temps sur la même connexion. */
export function enqueueWrite<T>(write: () => Promise<T>): Promise<T> {
  const result = writes.then(write);
  writes = result.catch(() => undefined);
  return result;
}

/**
 * Exécute une écriture, puis rafraîchit tous les écrans et les rappels.
 * Renvoie `false` (et prévient l'utilisateur) si l'enregistrement a échoué.
 * `settle` retarde seulement l'affichage, le temps qu'une animation se termine : l'écriture est immédiate.
 */
export function useMutation() {
  const db = useSQLiteContext();
  return async (write: (db: Db) => Promise<unknown>, { settle = 0 } = {}): Promise<boolean> => {
    try {
      await enqueueWrite(() => write(db));
    } catch (error) {
      console.error(error);
      showToast({ tone: 'error', text: "La modification n'a pas pu être enregistrée. Réessaie." });
      return false;
    }
    if (settle > 0) setTimeout(notifyDataChanged, settle);
    else notifyDataChanged();
    void syncReminders(db);
    return true;
  };
}
