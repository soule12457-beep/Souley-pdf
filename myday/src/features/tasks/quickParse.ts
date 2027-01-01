import { addDays, fromDayKey, toDayKey, weekdayIndex, type DayKey } from '@/utils/dates';
import { repeatOnDays, type DaysRepeat, type SimpleRepeat } from '@/utils/recurrence';

import type { Priority } from './repository';

export type Detected = 'date' | 'time' | 'priority' | 'repeat';

export interface QuickTask {
  /** Texte sans les mots reconnus. */
  title: string;
  date: DayKey | null;
  time: string | null;
  /** Fin d'un événement « de 14h à 16h » ; une tâche n'en a pas. */
  end: string | null;
  priority: Priority | null;
  repeat: SimpleRepeat | null;
  /** « tous les lundis et jeudis », pour un événement seulement. */
  days: DaysRepeat | null;
}

const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const DAY = `(?:${DAYS.join('|')})`;
/** Sans accents : « fevrier » se tape plus vite sur un téléphone. */
const MONTHS = [
  'janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre',
];
const MONTH = 'janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre';
const monthIndex = (name: string) =>
  MONTHS.indexOf(name.toLowerCase().replace(/é/g, 'e').replace(/û/g, 'u'));

// \b ne reconnaît pas les lettres accentuées : on délimite les mots par les espaces.
const word = (source: string) => new RegExp(`(^|\\s)(?:${source})(?=$|[\\s,.;])`, 'i');

const REPEATS: [RegExp, SimpleRepeat][] = [
  [word('(?:tous les jours|chaque jour)'), 'daily'],
  [word('(?:en semaine|du lundi au vendredi)'), 'weekdays'],
  [word('(?:toutes les semaines|chaque semaine)'), 'weekly'],
  [word('(?:tous les mois|chaque mois)'), 'monthly'],
  [word('(?:tous les ans|chaque année)'), 'yearly'],
];

/** Date exacte, ou null si elle n'existe pas (31 avril). */
function exactDate(day: number, month: number, year: number): DayKey | null {
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? toDayKey(date) : null;
}

/** Date valide la plus proche dans l'avenir ; une année écrite est respectée, sauf si la date est passée. */
function futureDate(day: number, month: number, written: string | undefined, today: DayKey): DayKey | null {
  const year = Number(today.slice(0, 4));
  const years = written ? [Number(written.length === 2 ? `20${written}` : written)] : [year, year + 1];
  return years.map((candidate) => exactDate(day, month, candidate)).find((key) => key !== null && key >= today) ?? null;
}

/** Prochain « 5 » du mois : ce mois-ci, ou le premier mois suivant qui a ce jour. */
function nextDayOfMonth(day: number, today: DayKey): DayKey | null {
  const [year = 0, month = 1] = today.split('-').map(Number);
  for (let shift = 0; shift < 4; shift += 1) {
    const index = month - 1 + shift;
    const key = exactDate(day, (index % 12) + 1, year + Math.floor(index / 12));
    if (key && key >= today) return key;
  }
  return null;
}

const nextWeekday = (index: number, today: DayKey) => addDays(today, (index - weekdayIndex(today) + 6) % 7 + 1);
const todayOrNext = (index: number, today: DayKey) => (index === weekdayIndex(today) ? today : nextWeekday(index, today));

const toTime = (hours: string, minutes = '0') =>
  Number(hours) > 23 || Number(minutes) > 59 ? null : `${hours.padStart(2, '0')}:${minutes.padStart(2, '0')}`;

const HOUR = '(\\d{1,2}) ?(?:h|heures?|:)(?: ?(\\d{2}))?';
/** Avant cette heure, « 1h30 » écrit sans « à » est plutôt une durée. */
const EARLY = 5;

/**
 * Lit une phrase comme « Appeler Paul demain à 14h30 !! ».
 * `ignored` liste les éléments que l'utilisateur a refusés : ils restent dans le titre.
 * Ce qui n'existe que pour un événement (fin, plusieurs jours) n'est retiré du texte que si `isEvent`.
 */
export function parseQuickTask(
  text: string,
  today: DayKey,
  ignored: ReadonlySet<Detected> = new Set(),
  isEvent = false,
): QuickTask {
  let title = text;
  const result: Omit<QuickTask, 'title'> = { date: null, time: null, end: null, priority: null, repeat: null, days: null };
  /** Endroit où la date a été retirée : une heure écrite juste après lui appartient. */
  let afterDate: number | null = null;
  /** Retire le motif du titre si `read` lui trouve un sens. */
  const take = (pattern: RegExp, read: (match: RegExpExecArray) => boolean): boolean => {
    const match = pattern.exec(title);
    if (!match || !read(match)) return false;
    afterDate = match.index;
    title = `${title.slice(0, match.index)} ${title.slice(match.index + match[0].length)}`;
    return true;
  };
  const setDate = (date: DayKey | null) => {
    result.date = date;
    return date !== null;
  };

  // « tous les lundis et jeudis » : une tâche ne sait pas le faire, la phrase reste alors entière.
  const several = word(`(?:tous les|chaque|les) ${DAY}s?(?:(?:, ?| et | )(?:les |chaque )?${DAY}s?)+`);
  const hasSeveral = several.test(title);
  if (!ignored.has('repeat')) {
    if (hasSeveral) {
      if (isEvent) {
        take(several, (match) => {
          const names = match[0].toLowerCase();
          const flags = DAYS.map((name) => (names.includes(name) ? '1' : '0'));
          result.days = repeatOnDays(flags.join(''));
          if (!ignored.has('date')) {
            const next = flags.flatMap((flag, index) => (flag === '1' ? [todayOrNext(index, today)] : [])).sort();
            result.date = next[0]!;
          }
          return true;
        });
      }
    } else {
      const found =
        take(word(`(?:tous les|chaque) (${DAYS.join('|')})s?`), (match) => {
          result.repeat = 'weekly';
          if (!ignored.has('date')) result.date = todayOrNext(DAYS.indexOf(match[2]!.toLowerCase()), today);
          return true;
        }) ||
        (!ignored.has('date') &&
          take(word('(?:le (\\d{1,2})(?:er)? (?:de chaque|de tous les) mois|tous les (\\d{1,2})(?:er)? du mois)'), (match) => {
            if (!setDate(nextDayOfMonth(Number(match[2] ?? match[3]), today))) return false;
            result.repeat = 'monthly';
            return true;
          }));
      if (!found) {
        for (const [pattern, repeat] of REPEATS) {
          if (take(pattern, () => Boolean((result.repeat = repeat)))) break;
        }
        afterDate = null;
      }
    }
  }

  if (!ignored.has('date') && !result.date) {
    const relative: [RegExp, DayKey][] = [
      [word('apr[èe]s[- ]demain'), addDays(today, 2)],
      [word("aujourd['’]hui"), today],
      [word('demain'), addDays(today, 1)],
    ];
    void (
      relative.some(([pattern, date]) => take(pattern, () => setDate(date))) ||
      // Le nom du jour est superflu devant une date : « mardi 5 janvier ».
      take(word(`(?:le )?(?:${DAY} )?(?:le )?(\\d{1,2})(?:er)? (${MONTH})(?: (\\d{4}))?`), (match) =>
        setDate(futureDate(Number(match[2]), monthIndex(match[3]!) + 1, match[4], today)),
      ) ||
      take(word(`(le )?(?:${DAY} )?(le )?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?`), (match) => {
        // « 1/2 litre » est une quantité.
        const isFraction = /(^|\s)(1\/[234]|[23]\/4|2\/3)$/.test(match[0]);
        if (isFraction && !match[2] && !match[3]) return false;
        return setDate(futureDate(Number(match[4]), Number(match[5]), match[6], today));
      }) ||
      take(new RegExp(`(^|\\s)(?:le |${DAY} )(?:le )?(\\d{1,2})(?:er)?(?=$|[,.;]|\\s+(?:(?:à|a|vers|de) )?\\d)`, 'i'), (match) =>
        setDate(nextDayOfMonth(Number(match[2]), today)),
      ) ||
      (!hasSeveral &&
        take(word(`(${DAYS.join('|')})(?: prochain)?`), (match) =>
          setDate(nextWeekday(DAYS.indexOf(match[2]!.toLowerCase()), today)),
        ))
    );
  }

  if (!ignored.has('time')) {
    const setTime = (time: string | null) => {
      result.time = time;
      return time !== null;
    };
    /** « de 14h à 16h », « 9h-10h30 ». Sans fin possible le même jour, la phrase reste lisible dans le titre. */
    const range = [
      word(`(?:de |entre )(\\d{1,2})(?: ?(?:h|heures?|:)(?: ?(\\d{2}))?)? (?:à|a|et|jusqu['’]à) ${HOUR}`),
      word(`(?:à |de )?${HOUR} ?(?:-|–|à|jusqu['’]à) ?${HOUR}`),
    ].find((pattern) => pattern.test(title));
    const readRange = (match: RegExpExecArray) => {
      const start = toTime(match[2]!, match[3]);
      const end = toTime(match[4]!, match[5]);
      if (!start || !end || !setTime(start)) return false;
      if (!isEvent || end <= start) return false;
      result.end = end;
      return true;
    };
    const rest = afterDate === null ? null : title.slice(afterDate);
    const next = rest && /^\s*(\d{1,2}) ?h(?: ?(\d{2}))?(?=$|[\s,.;])(?! de )/i.exec(rest);
    if (range) take(range, readRange);
    if (!result.time && next && setTime(toTime(next[1]!, next[2]))) {
      title = `${title.slice(0, afterDate!)} ${rest.slice(next[0].length)}`;
    }
    void (
      result.time ||
      take(word('(?:à|vers) midi'), () => setTime('12:00')) ||
      take(word(`(?:à|vers) ${HOUR}`), (match) => setTime(toTime(match[2]!, match[3]))) ||
      take(word('(a )?(\\d{1,2})[h:](\\d{2})'), (match) =>
        // « 1h30 » et « 2h » seuls peuvent être des durées : il faut « à », ou une heure vraisemblable.
        (Boolean(match[2]) || Number(match[3]) >= EARLY) && setTime(toTime(match[3]!, match[4])),
      ) ||
      take(word('a (\\d{1,2}) ?h'), (match) => Number(match[2]) > EARLY && setTime(toTime(match[2]!)))
    );
  }

  if (!ignored.has('priority')) {
    take(/(^|\s)(!{1,2})(?=$|\s)/, (match) => {
      result.priority = match[2] === '!!' ? 2 : 1;
      return true;
    });
  }

  // Une heure ou une répétition a besoin d'un jour.
  const needsDay = result.time || result.repeat || result.days;
  if (needsDay && !result.date && !ignored.has('date')) result.date = today;
  return { title: title.replace(/\s+([,.;])/g, '$1').replace(/\s+/g, ' ').trim(), ...result };
}

/** Prochain samedi (aujourd'hui si nous sommes samedi). */
export const nextWeekend = (today: DayKey) => addDays(today, (5 - weekdayIndex(today) + 7) % 7);
export const nextMonday = (today: DayKey) => nextWeekday(0, today);

export const isPast = (day: DayKey, time: string, minutesBefore: number, now: number) =>
  fromDayKey(day, time).getTime() - minutesBefore * 60_000 <= now;
