import { getSetting, setSetting } from '@/database/settings';
import type { Db } from '@/database/types';
import { listEventsBetween } from '@/features/agenda/repository';
import { getPreferences } from '@/features/settings/preferences';
import type { Placement } from '@/features/tasks/repository';
import { addDays, type DayKey } from '@/utils/dates';

import { HORIZON_DAYS, organize, type OpenTask, type Organization, type Suggestion } from './engine';

const REFUSED_KEY = 'organize_refused';

/** Refus enregistrés : pour chaque proposition, le dernier jour où ils comptent. */
async function getRefused(db: Db): Promise<Record<string, DayKey>> {
  try {
    const value = JSON.parse((await getSetting(db, REFUSED_KEY)) ?? '{}') as unknown;
    return typeof value === 'object' && value !== null ? (value as Record<string, DayKey>) : {};
  } catch {
    return {};
  }
}

export async function getOrganization(db: Db, today: DayKey, minute: string): Promise<Organization> {
  const { dayStart, dayEnd, taskMinutes } = await getPreferences(db);
  const last = addDays(today, HORIZON_DAYS);
  const tasks = await db.getAllAsync<OpenTask>(
    `SELECT id, title, priority, due_date, due_time, duration, repeat, reminder_minutes, created_at FROM tasks
     WHERE completed_at IS NULL AND (due_date IS NULL OR due_date <= ?) ORDER BY id`,
    last,
  );
  const refused = await getRefused(db);
  return organize({
    today, minute, tasks, dayStart, dayEnd, taskMinutes,
    events: await listEventsBetween(db, today, last),
    refused: new Set(Object.keys(refused).filter((key) => refused[key]! >= today)),
    now: Date.now(),
  });
}

/** Se souvient d'un refus ; les refus périmés sont oubliés au passage. */
export async function refuse(db: Db, { key, until }: Pick<Suggestion, 'key' | 'until'>, today: DayKey): Promise<void> {
  const kept = Object.entries(await getRefused(db)).filter(([, day]) => day >= today);
  await setSetting(db, REFUSED_KEY, JSON.stringify({ ...Object.fromEntries(kept), [key]: until }));
}

export async function forgetRefusal(db: Db, key: string): Promise<void> {
  const refused = await getRefused(db);
  delete refused[key];
  await setSetting(db, REFUSED_KEY, JSON.stringify(refused));
}

/** Nouvelle place d'une tâche si la proposition est acceptée. */
export function placementOf(suggestion: Suggestion, defaultReminder: number | null): Placement | null {
  if (suggestion.kind === 'conflict') return null;
  const { id, due_date, due_time, reminder_minutes } = suggestion.task;
  switch (suggestion.kind) {
    case 'place':
      return { id, due_date: suggestion.day, due_time: suggestion.time, reminder_minutes: reminder_minutes ?? defaultReminder };
    case 'move':
      return { id, due_date: suggestion.day, due_time, reminder_minutes };
    case 'remind':
      return { id, due_date, due_time, reminder_minutes: defaultReminder ?? 30 };
  }
}
