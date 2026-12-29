import type { Db } from '@/database/types';

export interface AgendaEvent {
  id: number;
  title: string;
  notes: string;
  location: string;
  color: string;
  day: string;
  /** null pour un événement qui dure toute la journée. */
  start_time: string | null;
  end_time: string | null;
  reminder_minutes: number | null;
}

export type EventInput = Omit<AgendaEvent, 'id'>;

export interface DayMarks {
  day: string;
  events: number;
  tasks: number;
}

export function listEventsOfDay(db: Db, day: string): Promise<AgendaEvent[]> {
  return db.getAllAsync<AgendaEvent>(
    'SELECT * FROM events WHERE day = ? ORDER BY start_time IS NOT NULL, start_time, id',
    day,
  );
}

/** Prochain événement à partir de maintenant (un événement en cours compte encore). */
export function getNextEvent(db: Db, today: string, time: string): Promise<AgendaEvent | null> {
  return db.getFirstAsync<AgendaEvent>(
    `SELECT * FROM events
     WHERE day > ? OR (day = ? AND (start_time IS NULL OR COALESCE(end_time, start_time) >= ?))
     ORDER BY day, start_time IS NULL, start_time, id LIMIT 1`,
    today,
    today,
    time,
  );
}

/** Nombre d'événements et de tâches ouvertes par jour, pour marquer le calendrier. */
export function listDayMarks(db: Db, from: string, to: string): Promise<DayMarks[]> {
  return db.getAllAsync<DayMarks>(
    `SELECT day, SUM(is_event) AS events, SUM(1 - is_event) AS tasks FROM (
       SELECT day, 1 AS is_event FROM events WHERE day BETWEEN ? AND ?
       UNION ALL
       SELECT due_date, 0 FROM tasks WHERE completed_at IS NULL AND due_date BETWEEN ? AND ?
     ) GROUP BY day`,
    from,
    to,
    from,
    to,
  );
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
  ];
  if (id === null) {
    await db.runAsync(
      `INSERT INTO events (title, notes, location, color, day, start_time, end_time, reminder_minutes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...values,
      now,
    );
  } else {
    await db.runAsync(
      `UPDATE events SET title = ?, notes = ?, location = ?, color = ?, day = ?, start_time = ?,
         end_time = ?, reminder_minutes = ? WHERE id = ?`,
      ...values,
      id,
    );
  }
}

export async function deleteEvent(db: Db, id: number): Promise<void> {
  await db.runAsync('DELETE FROM events WHERE id = ?', id);
}
