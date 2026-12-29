import { addDays, addMonths, daysBetween, fromDayKey, monthOf, weekdayIndex, type DayKey } from './dates';

export type Repeat = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';

export const REPEAT_LABELS: Record<Repeat, string> = {
  daily: 'Tous les jours',
  weekdays: 'Du lundi au vendredi',
  weekly: 'Toutes les semaines',
  monthly: 'Tous les mois',
  yearly: 'Tous les ans',
};

/** Même jour, `count` mois plus tard ; le 31 devient le dernier jour des mois plus courts. */
function shiftMonths(anchor: DayKey, count: number): DayKey {
  const month = addMonths(monthOf(anchor), count);
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const wanted = `${month}-${anchor.slice(8)}`;
  return wanted < last ? wanted : last;
}

function monthsBetween(from: DayKey, to: DayKey): number {
  const start = fromDayKey(from);
  const end = fromDayKey(to);
  return (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth();
}

/** Première occurrence le `from` ou après. `anchor` est le premier jour de la série. */
export function occurrenceFrom(anchor: DayKey, repeat: Repeat, from: DayKey): DayKey {
  const start = from > anchor ? from : anchor;
  switch (repeat) {
    case 'daily':
      return start;
    case 'weekdays': {
      const index = weekdayIndex(start);
      return index < 5 ? start : addDays(start, 7 - index);
    }
    case 'weekly':
      return addDays(anchor, Math.ceil(daysBetween(anchor, start) / 7) * 7);
    case 'monthly':
    case 'yearly': {
      const step = repeat === 'monthly' ? 1 : 12;
      const count = Math.floor(monthsBetween(anchor, start) / step) * step;
      const candidate = shiftMonths(anchor, count);
      return candidate >= start ? candidate : shiftMonths(anchor, count + step);
    }
  }
}

/** Toutes les occurrences entre deux jours inclus. */
export function occurrencesBetween(anchor: DayKey, repeat: Repeat, from: DayKey, to: DayKey): DayKey[] {
  const days: DayKey[] = [];
  let day = occurrenceFrom(anchor, repeat, from);
  while (day <= to) {
    days.push(day);
    day = occurrenceFrom(anchor, repeat, addDays(day, 1));
  }
  return days;
}
