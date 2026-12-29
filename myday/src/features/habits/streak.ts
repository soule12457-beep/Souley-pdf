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
