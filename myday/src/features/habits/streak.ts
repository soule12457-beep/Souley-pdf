import { addDays, weekdayIndex, type DayKey } from '@/utils/dates';

/** `weekdays` contient sept caractères '0' ou '1', du lundi au dimanche. */
export function isScheduled(weekdays: string, day: DayKey): boolean {
  return weekdays[weekdayIndex(day)] === '1';
}

/**
 * Nombre de jours prévus réussis à la suite. Les jours non prévus sont ignorés,
 * et la journée en cours ne casse pas la série tant qu'elle n'est pas finie.
 */
export function computeStreak(weekdays: string, doneDays: ReadonlySet<DayKey>, today: DayKey): number {
  if (!weekdays.includes('1')) return 0;
  let streak = 0;
  let day = today;
  if (!doneDays.has(day)) day = addDays(day, -1);
  for (;;) {
    if (doneDays.has(day)) streak += 1;
    else if (isScheduled(weekdays, day)) return streak;
    day = addDays(day, -1);
  }
}

/** Plus longue série jamais atteinte. Un jour fait hors programme compte aussi. */
export function computeBestStreak(weekdays: string, doneDays: ReadonlySet<DayKey>, today: DayKey): number {
  const first = [...doneDays].sort()[0];
  if (!first) return 0;
  let best = 0;
  let current = 0;
  for (let day = first; day <= today; day = addDays(day, 1)) {
    if (doneDays.has(day)) best = Math.max(best, (current += 1));
    else if (isScheduled(weekdays, day) && day !== today) current = 0;
  }
  return best;
}
