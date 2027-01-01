/**
 * Dates de l'application.
 * Un jour est stocké sous la forme 'AAAA-MM-JJ' et une heure 'HH:MM', toujours en heure locale :
 * ces textes se trient naturellement et ne dépendent pas du fuseau horaire.
 */
export type DayKey = string;

const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];

/** Initiales des jours, du lundi au dimanche. */
export const WEEKDAY_INITIALS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
export const WEEKDAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

const pad = (value: number) => String(value).padStart(2, '0');

export function toDayKey(date: Date): DayKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toTimeKey(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromDayKey(day: DayKey, time = '00:00'): Date {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return new Date(year, month - 1, date, hours, minutes);
}

export function addDays(day: DayKey, count: number): DayKey {
  // Calcul en temps universel : pas de changement d'heure à traverser, et bien plus rapide (les séries
  // d'habitudes l'appellent des milliers de fois).
  const date = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8)) + count));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Rang du jour dans la semaine : 0 = lundi … 6 = dimanche. */
export function weekdayIndex(day: DayKey): number {
  return (fromDayKey(day).getDay() + 6) % 7;
}

/** Les `count` jours qui se terminent à `end` inclus, du plus ancien au plus récent. */
export function lastDays(end: DayKey, count: number): DayKey[] {
  return Array.from({ length: count }, (_, index) => addDays(end, index - count + 1));
}

const dayOfMonth = (date: Date) => (date.getDate() === 1 ? '1er' : String(date.getDate()));

export function formatDayLong(day: DayKey): string {
  const date = fromDayKey(day);
  return `${WEEKDAYS[date.getDay()]} ${dayOfMonth(date)} ${MONTHS[date.getMonth()]}`;
}

export function formatDayShort(day: DayKey, today: DayKey): string {
  if (day === today) return "Aujourd'hui";
  if (day === addDays(today, 1)) return 'Demain';
  if (day === addDays(today, -1)) return 'Hier';
  const date = fromDayKey(day);
  const label = `${dayOfMonth(date)} ${MONTHS[date.getMonth()]}`;
  return day.slice(0, 4) === today.slice(0, 4) ? label : `${label} ${date.getFullYear()}`;
}

/** Mois au format 'AAAA-MM'. */
export const monthOf = (day: DayKey) => day.slice(0, 7);

export function addMonths(month: string, count: number): string {
  const date = fromDayKey(`${month}-01`);
  date.setMonth(date.getMonth() + count);
  return monthOf(toDayKey(date));
}

export function formatMonth(month: string): string {
  const date = fromDayKey(`${month}-01`);
  return capitalize(`${MONTHS[date.getMonth()]} ${date.getFullYear()}`);
}

/** Semaines complètes (lundi → dimanche) qui couvrent le mois. */
export function monthGrid(month: string): DayKey[][] {
  const first = `${month}-01`;
  let cursor = addDays(first, -weekdayIndex(first));
  const weeks: DayKey[][] = [];
  do {
    const start = cursor;
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(start, index)));
    cursor = addDays(start, 7);
  } while (monthOf(cursor) === month);
  return weeks;
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)} h ${pad(rest)}`;
}

/** Affichage d'un chronomètre : 'MM:SS', ou 'H:MM:SS' au-delà d'une heure. */
export function formatClock(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const rest = `${pad(Math.floor((totalSeconds % 3600) / 60))}:${pad(totalSeconds % 60)}`;
  return hours > 0 ? `${hours}:${rest}` : rest;
}

/** Nombre de jours de `from` à `to` (négatif si `to` est avant). */
export function daysBetween(from: DayKey, to: DayKey): number {
  // L'arrondi absorbe les jours de 23 ou 25 heures des changements d'heure.
  return Math.round((fromDayKey(to).getTime() - fromDayKey(from).getTime()) / 86_400_000);
}

/** Lundi de la semaine qui contient `day`. */
export const startOfWeek = (day: DayKey) => addDays(day, -weekdayIndex(day));

/** Les sept jours de la semaine qui contient `day`, du lundi au dimanche. */
export const weekDays = (day: DayKey) => lastDays(addDays(startOfWeek(day), 6), 7);

export function toMinutes(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Heure 'HH:MM' à partir des minutes depuis minuit, bornée à la journée. */
export function fromMinutes(minutes: number): string {
  const value = Math.min(23 * 60 + 59, Math.max(0, minutes));
  return `${pad(Math.floor(value / 60))}:${pad(value % 60)}`;
}

/** Jour court avec son nom : 'jeu. 31 décembre', ou Aujourd'hui, Demain, Hier. */
export function formatDayMedium(day: DayKey, today: DayKey): string {
  const short = formatDayShort(day, today);
  return /^\d/.test(short) ? `${capitalize(WEEKDAYS[fromDayKey(day).getDay()]!.slice(0, 3))}. ${short}` : short;
}

/** Accord simple : `plural(2, 'tâche')` donne '2 tâches'. */
export function plural(count: number, singular: string, many = `${singular}s`): string {
  return `${count} ${count > 1 ? many : singular}`;
}

/** Heure de fin, ou null si elle dépasserait minuit. */
export function endAfter(start: string, duration: number): string | null {
  const end = toMinutes(start) + duration;
  return end < 24 * 60 ? fromMinutes(end) : null;
}
