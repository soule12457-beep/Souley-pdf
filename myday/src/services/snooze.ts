import { getSetting, setSetting } from '@/database/settings';
import type { Db } from '@/database/types';

const KEY = 'snoozed';
export const SNOOZE_MINUTES = 10;

/** Rappels reportés : clé du rappel → nouvelle heure. */
export async function getSnoozed(db: Db): Promise<Record<string, number>> {
  const saved = await getSetting(db, KEY);
  return saved ? (JSON.parse(saved) as Record<string, number>) : {};
}

/** Reporte un rappel de quelques minutes et oublie les reports déjà passés. */
export async function snoozeReminder(db: Db, key: string, now: number): Promise<void> {
  const waiting = Object.entries(await getSnoozed(db)).filter(([, at]) => at > now);
  const next = { ...Object.fromEntries(waiting), [key]: now + SNOOZE_MINUTES * 60_000 };
  await setSetting(db, KEY, JSON.stringify(next));
}
