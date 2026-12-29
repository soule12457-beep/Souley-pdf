import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { toDayKey, toTimeKey } from '@/utils/dates';

/** Valeur tirée de l'horloge, réévaluée régulièrement et au retour dans l'application. */
function useClock(read: (now: Date) => string): string {
  const [value, setValue] = useState(() => read(new Date()));

  useEffect(() => {
    const refresh = () => setValue(read(new Date()));
    const timer = setInterval(refresh, 15_000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [read]);

  return value;
}

/** Jour courant ('AAAA-MM-JJ'), mis à jour au passage de minuit. */
export const useToday = () => useClock(toDayKey);

/** Heure courante ('HH:MM'). */
export const useMinute = () => useClock(toTimeKey);
