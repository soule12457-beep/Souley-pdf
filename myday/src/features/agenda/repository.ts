import type { Db } from '@/database/types';
import { addDays, fromMinutes, toMinutes, type DayKey } from '@/utils/dates';
import {
  daysOf, moveException, moveRepeat, moveUntil, occurrenceFrom, occurrencesBetween, seriesStart, type Repeat, type Series,
} from '@/utils/recurrence';

export interface AgendaEvent {
  id: number;
  title: string;
  notes: string;
  location: string;
  /** Choisie avant la 2.5 : conservée dans les données, mais plus affichée. Voir `tone`. */
  color: string;
  /** Couleur choisie par l'utilisateur, ou null pour l'accent du thème. */
  tone: string | null;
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

export type EventInput = Omit<AgendaEvent, 'id' | 'tone'> & Partial<Pick<AgendaEvent, 'tone'>>;

export interface DayMarks {
  day: DayKey;
  events: number;
  tasks: number;
  /** Couleurs différentes des événements du jour. */
  tones: (string | null)[];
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
  const markOf = (day: DayKey) => {
    const mark = marks.get(day) ?? { day, events: 0, tasks: 0, tones: [] };
    marks.set(day, mark);
    return mark;
  };
  for (const event of await listEventsBetween(db, from, to)) {
    const mark = markOf(event.day);
    mark.events += 1;
    if (!mark.tones.includes(event.tone)) mark.tones.push(event.tone);
  }
  const tasks = await db.getAllAsync<{ day: DayKey; total: number }>(
    `SELECT due_date AS day, COUNT(*) AS total FROM tasks
     WHERE completed_at IS NULL AND due_date BETWEEN ? AND ? GROUP BY due_date`,
    from,
    to,
  );
  for (const { day, total } of tasks) markOf(day).tasks = total;
  return [...marks.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}

export function getEvent(db: Db, id: number): Promise<AgendaEvent | null> {
  return db.getFirstAsync<AgendaEvent>('SELECT * FROM events WHERE id = ?', id);
}

/** Jour à montrer quand une série est ouverte sans préciser lequel : la prochaine occurrence, sinon la première. */
export async function getShownDay(db: Db, id: number, today: DayKey): Promise<DayKey | null> {
  const event = await getEvent(db, id);
  if (!event?.repeat) return event?.day ?? null;
  const from = event.day > today ? event.day : today;
  const upcoming = await listSeriesDays(db, event, from, addDays(from, HORIZON_DAYS));
  return upcoming[0] ?? occurrenceFrom(event.day, event.repeat, event.day);
}

/** Jours d'une série entre deux dates, sans ceux qui ont été retirés. */
async function listSeriesDays(db: Db, event: AgendaEvent, from: DayKey, to: DayKey): Promise<DayKey[]> {
  const removed = await listExceptions(db, event.id);
  const end = event.repeat_until && event.repeat_until < to ? event.repeat_until : to;
  return occurrencesBetween(event.day, event.repeat!, from, end).filter((day) => !removed.includes(day));
}

async function listExceptions(db: Db, id: number): Promise<DayKey[]> {
  const rows = await db.getAllAsync<{ day: DayKey }>('SELECT day FROM event_exceptions WHERE event_id = ?', id);
  return rows.map((row) => row.day);
}

/** Crée ou remplace un événement ; renvoie son identifiant. */
export async function saveEvent(db: Db, id: number | null, input: EventInput, now: number): Promise<number> {
  const values = [
    input.title.trim(),
    input.notes.trim(),
    input.location.trim(),
    input.color,
    // Le premier jour enregistré est toujours une vraie occurrence.
    input.repeat ? occurrenceFrom(input.day, input.repeat, input.day) : input.day,
    input.start_time,
    input.start_time ? input.end_time : null,
    input.start_time ? input.reminder_minutes : null,
    input.repeat,
    input.repeat ? input.repeat_until : null,
    input.tone ?? null,
  ];
  if (id === null) {
    const { lastInsertRowId } = await db.runAsync(
      `INSERT INTO events (title, notes, location, color, day, start_time, end_time, reminder_minutes,
         repeat, repeat_until, tone, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...values,
      now,
    );
    return lastInsertRowId;
  }
  await db.runAsync(
    `UPDATE events SET title = ?, notes = ?, location = ?, color = ?, day = ?, start_time = ?,
       end_time = ?, reminder_minutes = ?, repeat = ?, repeat_until = ?, tone = ? WHERE id = ?`,
    ...values,
    id,
  );
  return id;
}

export async function deleteEvent(db: Db, id: number): Promise<void> {
  await db.runAsync('DELETE FROM events WHERE id = ?', id);
}

/** Retire un seul jour d'une série. Une série dont il ne reste aucun jour disparaît. */
export async function skipOccurrence(db: Db, id: number, day: DayKey): Promise<void> {
  await db.runAsync('INSERT OR IGNORE INTO event_exceptions (event_id, day) VALUES (?, ?)', id, day);
  const event = await getEvent(db, id);
  if (!event?.repeat || !event.repeat_until) return;
  const left = await listSeriesDays(db, event, event.day, event.repeat_until);
  if (left.length === 0) await deleteEvent(db, id);
}

/** Modifie un seul jour d'une série : il devient un événement indépendant, dont l'identifiant est renvoyé. */
export async function detachOccurrence(
  db: Db, id: number, day: DayKey, input: EventInput, now: number,
): Promise<number> {
  let created = 0;
  await db.withTransactionAsync(async () => {
    await skipOccurrence(db, id, day);
    created = await saveEvent(db, null, { ...input, repeat: null, repeat_until: null }, now);
  });
  return created;
}

/** Modifie toute la série depuis l'occurrence `occurrence`. Les jours déjà retirés le restent. */
export async function saveSeries(
  db: Db, id: number, occurrence: DayKey, input: EventInput, now: number,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    const saved = await getEvent(db, id);
    if (!saved?.repeat || !input.repeat) {
      await saveEvent(db, id, input, now);
      await db.runAsync('DELETE FROM event_exceptions WHERE event_id = ?', id);
      return;
    }
    const old: Series = { day: saved.day, repeat: saved.repeat };
    const next: Series = {
      day: seriesStart(old, occurrence, input.day, input.repeat),
      repeat: input.repeat,
    };
    const moved = input.day !== occurrence;
    // Une date de fin que l'utilisateur vient de changer est respectée telle quelle.
    const until =
      moved && input.repeat_until && input.repeat_until === saved.repeat_until &&
      moveRepeat(old.repeat, occurrence, input.day) === next.repeat
        ? moveUntil(old, next, input.repeat_until)
        : input.repeat_until;
    const removed = await listExceptions(db, id);
    await saveEvent(db, id, { ...input, day: next.day, repeat_until: until }, now);
    await db.runAsync('DELETE FROM event_exceptions WHERE event_id = ?', id);
    for (const removedDay of removed) {
      const day = moveException(old, next, occurrence, input.day, removedDay);
      // L'occurrence déplacée doit se voir à l'arrivée, même sur un jour retiré auparavant.
      if (moved && day === input.day) continue;
      await db.runAsync('INSERT OR IGNORE INTO event_exceptions (event_id, day) VALUES (?, ?)', id, day);
    }
  });
}

export type Scope = 'one' | 'all';

/** Nouvelle place d'un événement glissé dans l'agenda. */
export interface Move {
  day: DayKey;
  start_time: string;
}

/** Vrai si déplacer toute la série aurait un effet : une série « tous les jours » ne change pas de jour. */
export const canMoveSeries = (event: AgendaEvent, to: Move) =>
  to.start_time !== event.start_time ||
  !event.repeat ||
  daysOf(event.repeat) === null ||
  moveRepeat(event.repeat, event.day, to.day) !== event.repeat;

/** Ce qu'il faut pour annuler un déplacement. */
export interface Undo {
  event: AgendaEvent;
  exceptions: DayKey[];
  /** Événement créé en séparant une occurrence. */
  created: number | null;
}

/** Déplace un événement, ou une occurrence de série (`event.day`), en gardant sa durée. */
export async function moveEvent(
  db: Db, event: AgendaEvent, to: Move, scope: Scope, now: number,
): Promise<Undo | null> {
  const saved = await getEvent(db, event.id);
  if (!saved?.start_time) return null;
  const undo: Undo = { event: saved, exceptions: await listExceptions(db, event.id), created: null };
  const end = saved.end_time
    ? fromMinutes(toMinutes(to.start_time) + toMinutes(saved.end_time) - toMinutes(saved.start_time))
    : null;
  const input: EventInput = { ...saved, day: to.day, start_time: to.start_time, end_time: end };
  if (!saved.repeat) await saveEvent(db, event.id, input, now);
  else if (scope === 'one') undo.created = await detachOccurrence(db, event.id, event.day, input, now);
  else {
    const repeat = moveRepeat(saved.repeat, event.day, to.day);
    await saveSeries(db, event.id, event.day, { ...input, repeat }, now);
  }
  return undo;
}

/** Remet un événement déplacé exactement comme avant. */
export async function undoMove(db: Db, { event, exceptions, created }: Undo, now: number): Promise<void> {
  await db.withTransactionAsync(async () => {
    if (created !== null) await deleteEvent(db, created);
    // La série a pu disparaître si c'était sa dernière occurrence.
    await db.runAsync(
      "INSERT OR IGNORE INTO events (id, title, color, day, created_at) VALUES (?, '', ?, ?, ?)",
      event.id, event.color, event.day, now,
    );
    await saveEvent(db, event.id, event, now);
    await db.runAsync('DELETE FROM event_exceptions WHERE event_id = ?', event.id);
    for (const day of exceptions) {
      await db.runAsync('INSERT INTO event_exceptions (event_id, day) VALUES (?, ?)', event.id, day);
    }
  });
}
