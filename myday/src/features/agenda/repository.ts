import type { Db } from '@/database/types';
import { addDays, type DayKey } from '@/utils/dates';
import { occurrencesBetween, type Repeat } from '@/utils/recurrence';

export interface AgendaEvent {
  id: number;
  title: string;
  notes: string;
  location: string;
  color: string;
  /** Pour un événement répété lu dans l'agenda : le jour de cette occurrence. */
  day: DayKey;
  /** null pour un événement qui dure toute la journée. */
  start_time: string | null;
  end_time: string | null;
  reminder_minutes: number | null;
  repeat: Repeat | null;
  /** Dernier jour possible de la série, ou null si elle ne s'arrête pas. */
  repeat_until: DayKey | null;
}

export type EventInput = Omit<AgendaEvent, 'id'>;

export interface DayMarks {
  day: DayKey;
  events: number;
  tasks: number;
}

/** Portée de la recherche du prochain événement. */
const HORIZON_DAYS = 370;

function compareEvents(a: AgendaEvent, b: AgendaEvent): number {
  const key = (event: AgendaEvent) => `${event.day} ${event.start_time ?? ''}`;
  return key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : a.id - b.id;
}

/** Événements entre deux jours inclus ; chaque occurrence d'une série est une ligne. */
export async function listEventsBetween(db: Db, from: DayKey, to: DayKey): Promise<AgendaEvent[]> {
  const rows = await db.getAllAsync<AgendaEvent>(
    `SELECT * FROM events
     WHERE (repeat IS NULL AND day BETWEEN ? AND ?)
        OR (repeat IS NOT NULL AND day <= ? AND (repeat_until IS NULL OR repeat_until >= ?))`,
    from,
    to,
    to,
    from,
  );
  if (!rows.some((row) => row.repeat)) return rows.sort(compareEvents);

  const exceptions = await db.getAllAsync<{ event_id: number; day: DayKey }>(
    'SELECT event_id, day FROM event_exceptions WHERE day BETWEEN ? AND ?',
    from,
    to,
  );
  const skipped = new Set(exceptions.map((row) => `${row.event_id}|${row.day}`));
  return rows
    .flatMap((row) => {
      if (!row.repeat) return [row];
      const end = row.repeat_until && row.repeat_until < to ? row.repeat_until : to;
      return occurrencesBetween(row.day, row.repeat, from, end)
        .filter((day) => !skipped.has(`${row.id}|${day}`))
        .map((day) => ({ ...row, day }));
    })
    .sort(compareEvents);
}

export function listEventsOfDay(db: Db, day: DayKey): Promise<AgendaEvent[]> {
  return listEventsBetween(db, day, day);
}

/** Prochain événement à partir de maintenant (un événement en cours compte encore). */
export async function getNextEvent(db: Db, today: DayKey, time: string): Promise<AgendaEvent | null> {
  // On regarde d'abord les prochains jours : c'est presque toujours suffisant.
  for (const [from, to] of [[0, 14], [15, HORIZON_DAYS]] as const) {
    const events = await listEventsBetween(db, addDays(today, from), addDays(today, to));
    const next = events.find(
      (event) => event.day > today || !event.start_time || (event.end_time ?? event.start_time) >= time,
    );
    if (next) return next;
  }
  return null;
}

/** Nombre d'événements et de tâches ouvertes par jour, pour marquer le calendrier. */
export async function listDayMarks(db: Db, from: DayKey, to: DayKey): Promise<DayMarks[]> {
  const marks = new Map<DayKey, DayMarks>();
  const add = (day: DayKey, events: number, tasks: number) => {
    const mark = marks.get(day) ?? { day, events: 0, tasks: 0 };
    marks.set(day, { day, events: mark.events + events, tasks: mark.tasks + tasks });
  };
  for (const event of await listEventsBetween(db, from, to)) add(event.day, 1, 0);
  const tasks = await db.getAllAsync<{ day: DayKey; total: number }>(
    `SELECT due_date AS day, COUNT(*) AS total FROM tasks
     WHERE completed_at IS NULL AND due_date BETWEEN ? AND ? GROUP BY due_date`,
    from,
    to,
  );
  for (const { day, total } of tasks) add(day, 0, total);
  return [...marks.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}

export function getEvent(db: Db, id: number): Promise<AgendaEvent | null> {
  return db.getFirstAsync<AgendaEvent>('SELECT * FROM events WHERE id = ?', id);
}

export async function saveEvent(db: Db, id: number | null, input: EventInput, now: number): Promise<void> {
  const values = [
    input.title.trim(),
    input.notes.trim(),
    input.location.trim(),
    input.color,
    input.day,
    input.start_time,
    input.start_time ? input.end_time : null,
    input.start_time ? input.reminder_minutes : null,
    input.repeat,
    input.repeat ? input.repeat_until : null,
  ];
  if (id === null) {
    await db.runAsync(
      `INSERT INTO events (title, notes, location, color, day, start_time, end_time, reminder_minutes,
         repeat, repeat_until, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...values,
      now,
    );
  } else {
    await db.runAsync(
      `UPDATE events SET title = ?, notes = ?, location = ?, color = ?, day = ?, start_time = ?,
         end_time = ?, reminder_minutes = ?, repeat = ?, repeat_until = ? WHERE id = ?`,
      ...values,
      id,
    );
  }
}

export async function deleteEvent(db: Db, id: number): Promise<void> {
  await db.runAsync('DELETE FROM events WHERE id = ?', id);
}

/** Retire un seul jour d'une série. */
export async function skipOccurrence(db: Db, id: number, day: DayKey): Promise<void> {
  await db.runAsync('INSERT OR IGNORE INTO event_exceptions (event_id, day) VALUES (?, ?)', id, day);
}

/** Modifie un seul jour d'une série : il devient un événement indépendant. */
export async function detachOccurrence(
  db: Db, id: number, day: DayKey, input: EventInput, now: number,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    await skipOccurrence(db, id, day);
    await saveEvent(db, null, { ...input, repeat: null, repeat_until: null }, now);
  });
}
