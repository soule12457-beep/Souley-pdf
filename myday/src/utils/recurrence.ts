import {
  addDays, addMonths, daysBetween, fromDayKey, monthOf, weekdayIndex, WEEKDAY_NAMES, type DayKey,
} from './dates';

/** Répétitions communes aux tâches et aux événements. */
export type SimpleRepeat = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';

/** Jours choisis, du lundi au dimanche : 'days:1010000' pour lundi et mercredi. */
export type DaysRepeat = `days:${string}`;
export type Repeat = SimpleRepeat | DaysRepeat;

export const REPEAT_LABELS: Record<SimpleRepeat, string> = {
  daily: 'Tous les jours',
  weekdays: 'Du lundi au vendredi',
  weekly: 'Toutes les semaines',
  monthly: 'Tous les mois',
  yearly: 'Tous les ans',
};

const isDays = (repeat: Repeat): repeat is DaysRepeat => repeat.startsWith('days:');

/** Jours concernés ('1010000'), ou null si la répétition suit la date de départ. */
export function daysOf(repeat: Repeat): string | null {
  if (repeat === 'daily') return '1111111';
  if (repeat === 'weekdays') return '1111100';
  return isDays(repeat) ? repeat.slice(5) : null;
}

export const repeatOnDays = (days: string): DaysRepeat => `days:${days}`;
export const onlyDay = (day: DayKey) => '0000000'.replace(/0/g, (_, index: number) => (index === weekdayIndex(day) ? '1' : '0'));

/** Lisible partout : « Tous les mois », « Lun., mer. et ven. ». */
export function repeatLabel(repeat: Repeat): string {
  if (!isDays(repeat)) return REPEAT_LABELS[repeat];
  const names = WEEKDAY_NAMES.filter((_, index) => repeat[5 + index] === '1');
  if (names.length === 0) return 'Aucun jour';
  if (names.length === 1) return `Le ${names[0]!.toLowerCase()}`;
  const short = names.map((name, index) => `${index === 0 ? name.slice(0, 3) : name.slice(0, 3).toLowerCase()}.`);
  return `${short.slice(0, -1).join(', ')} et ${short.at(-1)}`;
}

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

/** Après toute date affichée. */
const NEVER: DayKey = '9999-12-31';

/** Première occurrence le `from` ou après. `anchor` est le premier jour de la série. */
export function occurrenceFrom(anchor: DayKey, repeat: Repeat, from: DayKey): DayKey {
  const start = from > anchor ? from : anchor;
  if (isDays(repeat)) {
    const days = daysOf(repeat)!;
    for (let shift = 0; shift < 7; shift += 1) {
      const day = addDays(start, shift);
      if (days[weekdayIndex(day)] === '1') return day;
    }
    // Aucun jour choisi (donnée abîmée) : la série n'a pas d'occurrence.
    return NEVER;
  }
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
  while (day <= to && day < NEVER) {
    days.push(day);
    day = occurrenceFrom(anchor, repeat, addDays(day, 1));
  }
  return days;
}

export interface Series {
  day: DayKey;
  repeat: Repeat;
}

/** Décalage entre deux jours de la semaine, dans le sens du déplacement : de dimanche au mercredi suivant, +3. */
const weekShift = (from: DayKey, to: DayKey) => daysBetween(from, to) % 7;

/** Série de jours dont celui de `from` passe à `to` ; inchangée si l'arrivée en fait déjà partie. */
export function moveRepeat(repeat: Repeat, from: DayKey, to: DayKey): Repeat {
  const days = daysOf(repeat);
  const target = weekdayIndex(to);
  if (!days || days[target] === '1') return repeat;
  const source = weekdayIndex(from);
  const moved = [...days].map((flag, index) => (index === target ? '1' : index === source ? '0' : flag)).join('');
  return repeatOnDays(moved);
}

/**
 * Premier jour d'une série modifiée à partir de son occurrence `occurrence`, placée à `to` avec `repeat`.
 * Les occurrences passées restent : la série ne recommence pas au jour touché.
 */
export function seriesStart(old: Series, occurrence: DayKey, to: DayKey, repeat: Repeat): DayKey {
  const isFirst = occurrence <= old.day;
  if (daysOf(repeat)) {
    // Un jour coché remplacé par un autre garde le début ; sinon, déplacer la première occurrence le change.
    const restarts = isFirst && (repeat === old.repeat || daysBetween(occurrence, to) >= 7);
    if (to < old.day || restarts) return to;
    // Le premier jour recule avec les autres : sinon la première occurrence serait perdue.
    const shift = weekShift(occurrence, to);
    const leads = repeat !== old.repeat && weekdayIndex(old.day) === weekdayIndex(occurrence);
    return leads && shift < 0 && moveRepeat(old.repeat, occurrence, to) === repeat ? addDays(old.day, shift) : old.day;
  }
  if (isFirst || to < old.day) return repeat === old.repeat && !isFirst ? shiftStart(old, occurrence, to, repeat) : to;
  if (repeat === old.repeat) return occurrence === to ? old.day : shiftStart(old, occurrence, to, repeat);
  // Autre rythme : on remonte depuis le jour choisi, sans dépasser l'ancien début.
  if (repeat === 'weekly') return addDays(to, -Math.floor(daysBetween(old.day, to) / 7) * 7);
  const step = repeat === 'yearly' ? 12 : 1;
  let count = Math.floor(monthsBetween(old.day, to) / step) * step;
  while (count > 0 && (shiftMonths(to, -count) < old.day || !sameDate(to, -count))) count -= step;
  return shiftMonths(to, -count);
}

/** Décale le début d'une série d'autant que l'une de ses occurrences. */
function shiftStart(old: Series, occurrence: DayKey, to: DayKey, repeat: Repeat): DayKey {
  if (repeat === 'weekly') return addDays(old.day, daysBetween(occurrence, to));
  const step = repeat === 'yearly' ? 12 : 1;
  let count = monthsBetween(old.day, occurrence);
  while (count > 0 && !sameDate(to, -count)) count -= step;
  return shiftMonths(to, -count);
}

/** Faux si le mois d'arrivée est trop court : commencer le 28 ferait oublier que la série tombe le 31. */
const sameDate = (day: DayKey, months: number) => shiftMonths(day, months).slice(8) === day.slice(8);

/** Dernier jour d'une série déplacée : reculé s'il le faut pour garder autant d'occurrences qu'avant. */
export function moveUntil(old: Series, next: Series, until: DayKey): DayKey {
  // Une série « tous les jours » garde ses jours : seul son début a pu changer.
  if (daysOf(next.repeat) && next.repeat === old.repeat) return until;
  let left = occurrencesBetween(old.day, old.repeat, old.day, until).length;
  let day = occurrenceFrom(next.day, next.repeat, next.day);
  while (left > 1 && day < NEVER) {
    day = occurrenceFrom(next.day, next.repeat, addDays(day, 1));
    left -= 1;
  }
  return left === 1 && day > until && day < NEVER ? day : until;
}

/** Jour retiré d'une série, suivi dans la série modifiée : il ne doit pas réapparaître. */
export function moveException(old: Series, next: Series, occurrence: DayKey, to: DayKey, day: DayKey): DayKey {
  if (occurrence === to) return day;
  if (daysOf(next.repeat)) {
    const shift = weekShift(occurrence, to);
    return next.repeat !== old.repeat && weekdayIndex(day) === weekdayIndex(occurrence) ? addDays(day, shift) : day;
  }
  if (next.repeat !== old.repeat) return day;
  if (next.repeat === 'weekly') return addDays(day, daysBetween(old.day, next.day));
  return shiftMonths(next.day, monthsBetween(old.day, day));
}
