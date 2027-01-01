import { getSetting, setSetting } from '@/database/settings';
import type { Db } from '@/database/types';
import { NO_CRITERIA, type TaskCriteria, type TaskSort } from '@/features/tasks/filters';
import type { Priority } from '@/features/tasks/repository';
import type { HapticLevel } from '@/services/haptics';

export const START_TABS = [
  { value: 'index', label: 'Accueil', icon: 'house' },
  { value: 'tasks', label: 'Tâches', icon: 'list-checks' },
  { value: 'agenda', label: 'Agenda', icon: 'calendar' },
  { value: 'habits', label: 'Habitudes', icon: 'repeat' },
  { value: 'focus', label: 'Focus', icon: 'timer' },
] as const;

export const AGENDA_VIEWS = [
  { value: 'day', label: 'Jour' },
  { value: 'week', label: 'Semaine' },
  { value: 'month', label: 'Mois' },
  { value: 'list', label: 'Liste' },
] as const;

export type StartTab = (typeof START_TABS)[number]['value'];
export type AgendaView = (typeof AGENDA_VIEWS)[number]['value'];

export interface Preferences {
  startTab: StartTab;
  haptics: HapticLevel;
  homeHabits: boolean;
  /** Propositions d'organisation sur l'accueil. */
  homeOrganize: boolean;
  homeWeek: boolean;
  homeProjects: boolean;
  /** Plage dans laquelle les tâches peuvent être placées. */
  dayStart: string;
  dayEnd: string;
  /** Durée supposée d'une tâche qui n'en a pas, en minutes. */
  taskMinutes: number;
  /** Durée proposée pour un nouvel événement, en minutes. */
  eventMinutes: number;
  /** Rappel proposé quand on donne une heure à une tâche ou à un événement. */
  defaultReminder: number | null;
  notifyTasks: boolean;
  notifyEvents: boolean;
  notifyHabits: boolean;
  /** Heure du programme du matin, ou null s'il est désactivé. */
  morning: string | null;
  /** Heure du bilan du soir, ou null s'il est désactivé. */
  evening: string | null;
  /** Dernière vue de l'agenda et derniers filtres des tâches, retrouvés à la réouverture. */
  agendaView: AgendaView;
  tasks: TaskCriteria;
}

export const DEFAULT_PREFERENCES: Preferences = {
  startTab: 'index',
  haptics: 'full',
  homeHabits: true,
  homeOrganize: true,
  homeWeek: true,
  homeProjects: true,
  dayStart: '08:00',
  dayEnd: '21:00',
  taskMinutes: 30,
  eventMinutes: 60,
  defaultReminder: null,
  notifyTasks: true,
  notifyEvents: true,
  notifyHabits: true,
  morning: null,
  evening: null,
  agendaView: 'day',
  tasks: NO_CRITERIA,
};

const KEY = 'preferences';
const SORTS: readonly TaskSort[] = ['date', 'priority'];

const oneOf = <T>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;
const minutes = (value: unknown, min: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= 10_080 ? value : undefined;
const time = (value: unknown) =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null;

/** Préférences enregistrées. Une valeur absente ou illisible reprend sa valeur par défaut. */
export async function getPreferences(db: Db): Promise<Preferences> {
  const saved = await getSetting(db, KEY);
  if (!saved) return DEFAULT_PREFERENCES;
  let value: Partial<Record<keyof Preferences, unknown>> | null;
  try {
    value = JSON.parse(saved) as typeof value;
  } catch {
    return DEFAULT_PREFERENCES;
  }
  if (typeof value !== 'object' || value === null) return DEFAULT_PREFERENCES;
  // Une journée qui finirait avant de commencer ne laisserait aucune place.
  const [dayStart, dayEnd] = [time(value.dayStart), time(value.dayEnd)];
  const validDay = dayStart !== null && dayEnd !== null && dayStart < dayEnd;
  const criteria = (value.tasks ?? {}) as Partial<TaskCriteria>;
  return {
    startTab: oneOf(value.startTab, START_TABS.map((tab) => tab.value), 'index'),
    // Avant la 2.6, c'était un simple oui ou non.
    haptics: value.haptics === false ? 'off' : oneOf<HapticLevel>(value.haptics, ['off', 'light', 'full'], 'full'),
    homeHabits: value.homeHabits !== false,
    homeOrganize: value.homeOrganize !== false,
    dayStart: validDay ? dayStart : DEFAULT_PREFERENCES.dayStart,
    dayEnd: validDay ? dayEnd : DEFAULT_PREFERENCES.dayEnd,
    taskMinutes: minutes(value.taskMinutes, 5) ?? DEFAULT_PREFERENCES.taskMinutes,
    homeWeek: value.homeWeek !== false,
    homeProjects: value.homeProjects !== false,
    eventMinutes: minutes(value.eventMinutes, 5) ?? DEFAULT_PREFERENCES.eventMinutes,
    defaultReminder: minutes(value.defaultReminder, 0) ?? null,
    notifyTasks: value.notifyTasks !== false,
    notifyEvents: value.notifyEvents !== false,
    notifyHabits: value.notifyHabits !== false,
    morning: time(value.morning),
    evening: time(value.evening),
    agendaView: oneOf(value.agendaView, AGENDA_VIEWS.map((view) => view.value), 'day'),
    tasks: {
      minPriority: oneOf<Priority>(criteria.minPriority, [0, 1, 2], 0),
      project: typeof criteria.project === 'number' ? criteria.project : null,
      sort: oneOf(criteria.sort, SORTS, 'date'),
    },
  };
}

export async function savePreferences(db: Db, changes: Partial<Preferences>): Promise<void> {
  await setSetting(db, KEY, JSON.stringify({ ...(await getPreferences(db)), ...changes }));
}
