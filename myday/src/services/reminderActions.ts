import type { Db } from '@/database/types';
import { getHabit, setHabitDone } from '@/features/habits/repository';
import { getTask, setTaskDone } from '@/features/tasks/repository';
import { toDayKey } from '@/utils/dates';

import type { ReminderTarget } from './reminderPlan';
import { SNOOZE_MINUTES, snoozeReminder } from './snooze';

export function isReminderTarget(value: unknown): value is ReminderTarget {
  const { kind, id, key } = (value ?? {}) as Partial<ReminderTarget>;
  return typeof kind === 'string' && typeof id === 'number' && typeof key === 'string';
}

/**
 * Applique le bouton touché sous un rappel et renvoie le message à afficher.
 * `shownAt` : moment où le rappel est apparu. Une habitude compte pour ce jour-là, même touchée après minuit.
 */
export async function applyReminderAction(
  db: Db,
  action: 'done' | 'snooze',
  target: ReminderTarget,
  shownAt: number,
  now: number,
): Promise<string> {
  if (action === 'snooze') {
    await snoozeReminder(db, target.key, now);
    return `Rappel reporté de ${SNOOZE_MINUTES} min`;
  }
  if (target.kind === 'habit') {
    const habit = await getHabit(db, target.id);
    if (!habit) return "Cette habitude n'existe plus";
    await setHabitDone(db, habit.id, toDayKey(new Date(shownAt)), true);
    return `« ${habit.name} » : fait`;
  }
  const task = await getTask(db, target.id);
  if (!task) return "Cette tâche n'existe plus";
  // Déjà cochée entre-temps : recommencer créerait une répétition en double.
  if (task.completed_at === null) await setTaskDone(db, task.id, true, now);
  return `« ${task.title} » terminée`;
}
