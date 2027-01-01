import { addDays, fromDayKey, toDayKey, weekdayIndex, type DayKey } from '@/utils/dates';
import type { SimpleRepeat } from '@/utils/recurrence';

import type { Priority } from './repository';

export type Detected = 'date' | 'time' | 'priority' | 'repeat';

export interface QuickTask {
  /** Texte sans les mots reconnus. */
  title: string;
  date: DayKey | null;
  time: string | null;
  priority: Priority | null;
  repeat: SimpleRepeat | null;
}

const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const MONTHS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];

// \b ne reconnaît pas les lettres accentuées : on délimite les mots par les espaces.
const word = (source: string) => new RegExp(`(^|\\s)(?:${source})(?=$|[\\s,.;])`, 'i');

const REPEATS: [RegExp, SimpleRepeat][] = [
  [word('(?:tous les jours|chaque jour)'), 'daily'],
  [word('(?:en semaine|du lundi au vendredi)'), 'weekdays'],
  [word('(?:toutes les semaines|chaque semaine)'), 'weekly'],
  [word('(?:tous les mois|chaque mois)'), 'monthly'],
  [word('(?:tous les ans|chaque année)'), 'yearly'],
];

/** Date valide la plus proche dans l'avenir pour un jour et un mois donnés. */
function futureDate(day: number, month: number, today: DayKey): DayKey | null {
  const year = Number(today.slice(0, 4));
  for (const candidate of [year, year + 1]) {
    const date = new Date(candidate, month - 1, day);
    if (date.getMonth() !== month - 1 || date.getDate() !== day) continue;
    const key = toDayKey(date);
    if (key >= today) return key;
  }
  return null;
}

const nextWeekday = (index: number, today: DayKey) => addDays(today, (index - weekdayIndex(today) + 6) % 7 + 1);

/**
 * Lit une phrase comme « Appeler Paul demain à 14h30 !! ».
 * `ignored` liste les éléments que l'utilisateur a refusés : ils restent dans le titre.
 */
export function parseQuickTask(text: string, today: DayKey, ignored: ReadonlySet<Detected> = new Set()): QuickTask {
  let title = text;
  const result: Omit<QuickTask, 'title'> = { date: null, time: null, priority: null, repeat: null };
  /** Retire le motif du titre si `read` lui trouve un sens. */
  const take = (pattern: RegExp, read: (match: RegExpExecArray) => boolean): boolean => {
    const match = pattern.exec(title);
    if (!match || !read(match)) return false;
    title = `${title.slice(0, match.index)} ${title.slice(match.index + match[0].length)}`;
    return true;
  };

  if (!ignored.has('repeat')) {
    const weekly = take(word(`(?:tous les|chaque) (${DAYS.join('|')})s?`), (match) => {
      result.repeat = 'weekly';
      if (!ignored.has('date')) {
        const index = DAYS.indexOf(match[2]!.toLowerCase());
        result.date = index === weekdayIndex(today) ? today : nextWeekday(index, today);
      }
      return true;
    });
    if (!weekly) {
      for (const [pattern, repeat] of REPEATS) {
        if (take(pattern, () => Boolean((result.repeat = repeat)))) break;
      }
    }
  }

  if (!ignored.has('date') && !result.date) {
    const relative: [RegExp, DayKey][] = [
      [word('après[- ]demain'), addDays(today, 2)],
      [word("aujourd['’]hui"), today],
      [word('demain'), addDays(today, 1)],
    ];
    const setDate = (date: DayKey | null) => {
      result.date = date;
      return date !== null;
    };
    void (
      relative.some(([pattern, date]) => take(pattern, () => setDate(date))) ||
      take(word(`(?:le )?(\\d{1,2})(?:er)? (${MONTHS.join('|')})`), (match) =>
        setDate(futureDate(Number(match[2]), MONTHS.indexOf(match[3]!.toLowerCase()) + 1, today)),
      ) ||
      take(word('(?:le )?(\\d{1,2})/(\\d{1,2})'), (match) =>
        setDate(futureDate(Number(match[2]), Number(match[3]), today)),
      ) ||
      take(word(`(${DAYS.join('|')})(?: prochain)?`), (match) =>
        setDate(nextWeekday(DAYS.indexOf(match[2]!.toLowerCase()), today)),
      )
    );
  }

  if (!ignored.has('time')) {
    // « 2h » seul peut être une durée : il faut « à », ou des minutes.
    const setTime = (hours: string, minutes = '0') => {
      if (Number(hours) > 23 || Number(minutes) > 59) return false;
      result.time = `${hours.padStart(2, '0')}:${minutes.padStart(2, '0')}`;
      return true;
    };
    void (
      take(word('(?:à|vers) (\\d{1,2}) ?(?:h|heures?|:)(?: ?(\\d{2}))?'), (match) => setTime(match[2]!, match[3])) ||
      take(word('(\\d{1,2})[h:](\\d{2})'), (match) => setTime(match[2]!, match[3]))
    );
  }

  if (!ignored.has('priority')) {
    take(/(^|\s)(!{1,2})(?=$|\s)/, (match) => {
      result.priority = match[2] === '!!' ? 2 : 1;
      return true;
    });
  }

  // Une heure ou une répétition a besoin d'un jour.
  if ((result.time || result.repeat) && !result.date && !ignored.has('date')) result.date = today;
  return { title: title.replace(/\s+([,.;])/g, '$1').replace(/\s+/g, ' ').trim(), ...result };
}

/** Prochain samedi (aujourd'hui si nous sommes samedi). */
export const nextWeekend = (today: DayKey) => addDays(today, (5 - weekdayIndex(today) + 7) % 7);
export const nextMonday = (today: DayKey) => nextWeekday(0, today);

export const isPast = (day: DayKey, time: string, minutesBefore: number, now: number) =>
  fromDayKey(day, time).getTime() - minutesBefore * 60_000 <= now;
