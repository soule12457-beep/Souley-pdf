import { endAfter, fromMinutes, toMinutes } from '@/utils/dates';

export interface Slot<T> {
  item: T;
  start: number;
  end: number;
  /** Colonne occupée et nombre de colonnes du groupe, quand des éléments se chevauchent. */
  column: number;
  columns: number;
}

/** Durée affichée quand l'heure de fin n'est pas connue. */
export const DEFAULT_MINUTES = 60;

/** Fin d'une tâche dans l'agenda, quand sa durée est connue. */
export const taskEnd = (task: { due_time: string | null; duration: number | null }) =>
  task.due_time && task.duration ? endAfter(task.due_time, task.duration) : null;

/** Place les éléments d'une journée côte à côte quand ils se chevauchent. */
export function layoutDay<T extends { start_time: string | null; end_time: string | null }>(items: T[]): Slot<T>[] {
  const slots = items
    .flatMap((item) => {
      if (!item.start_time) return [];
      const start = toMinutes(item.start_time);
      const end = item.end_time ? toMinutes(item.end_time) : Math.min(start + DEFAULT_MINUTES, 24 * 60);
      // Une hauteur minimale garde les événements très courts lisibles.
      return [{ item, start, end: Math.max(end, start + 30), column: 0, columns: 1 }];
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);

  let group: Slot<T>[] = [];
  let groupEnd = 0;
  const closeGroup = () => {
    const columns = Math.max(0, ...group.map((slot) => slot.column)) + 1;
    for (const slot of group) slot.columns = columns;
    group = [];
  };
  for (const slot of slots) {
    if (slot.start >= groupEnd) closeGroup();
    const busy = new Set(group.filter((other) => other.end > slot.start).map((other) => other.column));
    while (busy.has(slot.column)) slot.column += 1;
    groupEnd = Math.max(group.length ? groupEnd : 0, slot.end);
    group.push(slot);
  }
  closeGroup();
  return slots;
}

/** Un événement déplacé se cale sur les quarts d'heure. */
export const SNAP_MINUTES = 15;

/** Décale un horaire en gardant sa durée, sans sortir de la journée. */
export function shiftTime(start: string, end: string | null, minutes: number): { start_time: string; end_time: string | null } {
  const from = toMinutes(start);
  const duration = end ? toMinutes(end) - from : 0;
  // Sans changement d'heure, un début à 10:10 reste à 10:10.
  if (minutes === 0) return { start_time: start, end_time: end };
  const snapped = Math.round((from + minutes) / SNAP_MINUTES) * SNAP_MINUTES;
  const latest = Math.floor((24 * 60 - 1 - duration) / SNAP_MINUTES) * SNAP_MINUTES;
  const next = Math.max(0, Math.min(latest, snapped));
  return { start_time: fromMinutes(next), end_time: end && fromMinutes(next + duration) };
}
