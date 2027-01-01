import { DEFAULT_MINUTES } from '@/features/agenda/layout';
import type { AgendaEvent, Move } from '@/features/agenda/repository';
import type { Task } from '@/features/tasks/repository';
import { addDays, endAfter, fromMinutes, toMinutes, type DayKey } from '@/utils/dates';

/**
 * Organisation de la journée par de simples règles : mêmes données, mêmes propositions, toujours.
 * Rien ici n'écrit dans la base : chaque proposition attend l'accord de l'utilisateur.
 */

export type OpenTask = Pick<
  Task,
  'id' | 'title' | 'priority' | 'due_date' | 'due_time' | 'duration' | 'repeat' | 'reminder_minutes'
> & { created_at: number };

export interface OrganizeInput {
  today: DayKey;
  /** Heure actuelle, 'HH:MM'. */
  minute: string;
  /** Événements d'aujourd'hui à la fin de l'horizon, occurrences comprises. */
  events: AgendaEvent[];
  /** Tâches ouvertes, avec ou sans date. */
  tasks: OpenTask[];
  dayStart: string;
  dayEnd: string;
  taskMinutes: number;
  /** Propositions déjà refusées. */
  refused: ReadonlySet<string>;
  now: number;
}

interface Base {
  /** Reconnaît la même proposition d'une fois sur l'autre, pour se souvenir d'un refus. */
  key: string;
  /** Dernier jour où un refus compte. */
  until: DayKey;
}

export type Suggestion = Base &
  (
    | { kind: 'conflict'; event: AgendaEvent; other: AgendaEvent; to: Move | null }
    | { kind: 'place'; task: OpenTask; day: DayKey; time: string; late: boolean }
    | { kind: 'move'; task: OpenTask; day: DayKey; reason: 'late' | 'full' | 'overload' | 'undated' }
    | { kind: 'remind'; task: OpenTask }
  );

export type SuggestionOf<K extends Suggestion['kind']> = Extract<Suggestion, { kind: K }>;

export interface Organization {
  suggestions: Suggestion[];
  /** Temps encore libre aujourd'hui et temps demandé par les tâches sans heure, en minutes. */
  freeMinutes: number;
  neededMinutes: number;
  /** Jours à venir trop remplis, même si rien ne peut en être retiré. */
  overloads: { day: DayKey; minutes: number; available: number }[];
}

export const HORIZON_DAYS = 14;
/** Jours à venir dont on surveille la charge. */
const WATCHED_DAYS = 7;
/** Part de la journée qu'on accepte de remplir : le reste absorbe les imprévus. */
const FILL = 0.85;
/** Respiration après un événement ou une tâche, et pas des horaires proposés. */
const BREAK = 10;
const STEP = 15;
/** Une idée sans date est rappelée au bout de ce délai, et après un refus. */
const FORGOTTEN_DAYS = 14;
const MAX_UNDATED = 3;
/** Au-delà, la liste ne se lit plus : les suivantes apparaissent une fois les premières traitées. */
const MAX_MOVES = 10;
const MAX_CONFLICTS = 10;
const DAY_MS = 86_400_000;

interface Span {
  start: number;
  end: number;
}

/** Sans heure de fin, on sait seulement que l'événement a lieu à cet instant. */
const exactSpan = (event: Pick<AgendaEvent, 'start_time' | 'end_time'>): Span | null => {
  if (!event.start_time) return null;
  const start = toMinutes(event.start_time);
  const end = event.end_time ? toMinutes(event.end_time) : start + 1;
  return { start, end: Math.max(end, start + 1) };
};

const overlap = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

/** Événements du même jour qui se chevauchent avec l'horaire donné. */
export function findOverlaps(
  events: AgendaEvent[],
  slot: Pick<AgendaEvent, 'start_time' | 'end_time'>,
  except: number | null = null,
): AgendaEvent[] {
  const span = exactSpan(slot);
  if (!span) return [];
  return events.filter((event) => {
    const other = exactSpan(event);
    return event.id !== except && other !== null && overlap(span, other);
  });
}

/** Paires d'événements qui se chevauchent, jour par jour. */
export function findConflicts(events: AgendaEvent[]): [AgendaEvent, AgendaEvent][] {
  const byDay = new Map<DayKey, AgendaEvent[]>();
  for (const event of events) {
    if (!event.start_time) continue;
    const day = byDay.get(event.day);
    if (day) day.push(event);
    else byDay.set(event.day, [event]);
  }
  return [...byDay.values()].flatMap((day) => {
    const sorted = [...day].sort((a, b) => (a.start_time! < b.start_time! ? -1 : a.start_time! > b.start_time! ? 1 : a.id - b.id));
    return sorted.flatMap((event, index) =>
      findOverlaps(sorted.slice(index + 1), event).map((other): [AgendaEvent, AgendaEvent] => [event, other]),
    );
  });
}

/** Réunit les créneaux qui se touchent, sans sortir de la journée. */
function merge(spans: Span[], from: number, to: number): Span[] {
  const merged: Span[] = [];
  for (const { start, end } of [...spans].sort((a, b) => a.start - b.start)) {
    const span = { start: Math.max(start, from), end: Math.min(end, to) };
    if (span.end <= span.start) continue;
    const last = merged.at(-1);
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else merged.push(span);
  }
  return merged;
}

const total = (spans: Span[]) => spans.reduce((sum, { start, end }) => sum + end - start, 0);
const roundUp = (minutes: number) => Math.ceil(minutes / STEP) * STEP;

/** Premier début possible pour `length` minutes entre `from` et `to`, en laissant souffler après ce qui précède. */
function firstSlot(busy: Span[], from: number, to: number, length: number): number | null {
  let cursor = roundUp(from);
  for (const span of [...busy].sort((a, b) => a.start - b.start)) {
    if (span.end <= cursor - BREAK) continue;
    if (cursor + length <= span.start) break;
    cursor = Math.max(cursor, roundUp(span.end + BREAK));
  }
  return cursor + length <= to ? cursor : null;
}

export function organize(input: OrganizeInput): Organization {
  const { today, events, tasks, refused, taskMinutes } = input;
  const now = toMinutes(input.minute);
  const dayStart = toMinutes(input.dayStart);
  const dayEnd = toMinutes(input.dayEnd);
  const window = dayEnd - dayStart;
  const suggestions: Suggestion[] = [];
  const suggest = (suggestion: Suggestion) => {
    if (!refused.has(suggestion.key)) suggestions.push(suggestion);
  };
  const lengthOf = (task: OpenTask) => task.duration ?? taskMinutes;

  const eventSpans = (day: DayKey, except?: AgendaEvent): Span[] =>
    events.flatMap((event) => {
      if (event.day !== day || !event.start_time || event === except) return [];
      const start = toMinutes(event.start_time);
      return [{ start, end: event.end_time ? toMinutes(event.end_time) : start + DEFAULT_MINUTES }];
    });
  const taskSpans = (day: DayKey): Span[] =>
    tasks.flatMap((task) => {
      if (task.due_date !== day || !task.due_time) return [];
      const start = toMinutes(task.due_time);
      return [{ start, end: start + lengthOf(task) }];
    });

  // 1. Événements qui se chevauchent. Une même paire de séries n'est signalée qu'une fois.
  const seen = new Set<string>();
  let conflicts = 0;
  for (const [first, second] of findConflicts(events)) {
    const isOver = (event: AgendaEvent) => event.day === today && exactSpan(event)!.end <= now;
    if (first.day < today || isOver(first) || isOver(second)) continue;
    const key = `conflict-${[first, second]
      .map((event) => `${event.id}@${event.start_time}-${event.end_time ?? ''}`)
      .sort()
      .join('/')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (refused.has(key)) continue;
    if ((conflicts += 1) > MAX_CONFLICTS) break;
    // On déplace de préférence l'événement isolé, puis celui qui commence en dernier, s'il n'a pas commencé.
    const started = (event: AgendaEvent) => event.day === today && toMinutes(event.start_time!) <= now;
    const swap = (second.repeat !== null && first.repeat === null && !started(first)) || started(second);
    const [moved, kept] = swap ? [first, second] : [second, first];
    const span = exactSpan(moved)!;
    const length = moved.end_time ? span.end - span.start : 0;
    const busy = [...eventSpans(moved.day, moved), ...taskSpans(moved.day)];
    const from = Math.max(exactSpan(kept)!.end, moved.day === today ? now : 0);
    const start = started(moved) ? null : firstSlot(busy, from, Math.max(dayEnd, span.end), Math.max(length, STEP));
    suggest({
      kind: 'conflict', key, until: addDays(today, 365), event: moved, other: kept,
      to: start === null ? null : { day: moved.day, start_time: fromMinutes(start) },
    });
  }

  // 2. La journée : les tâches sans heure, en retard ou dont l'heure est passée prennent place dans le temps libre.
  const from = Math.max(dayStart, now);
  const isMissed = (task: OpenTask) =>
    task.due_date! < today || (task.due_time !== null && toMinutes(task.due_time) + lengthOf(task) <= now);
  const pool = tasks
    .filter((task) => task.due_date !== null && task.due_date <= today && (task.due_time === null || isMissed(task)))
    .sort(
      (a, b) =>
        b.priority - a.priority ||
        (a.due_date! < b.due_date! ? -1 : a.due_date! > b.due_date! ? 1 : 0) ||
        lengthOf(a) - lengthOf(b) ||
        a.id - b.id,
    );
  const busyToday = [
    ...eventSpans(today),
    ...tasks.flatMap((task) =>
      task.due_date === today && task.due_time && !isMissed(task)
        ? [{ start: toMinutes(task.due_time), end: toMinutes(task.due_time) + lengthOf(task) }]
        : [],
    ),
  ];
  const freeMinutes = Math.max(0, dayEnd - from - total(merge(busyToday, from, dayEnd)));
  const neededMinutes = pool.reduce((sum, task) => sum + lengthOf(task), 0);

  /** Temps pris par jour : événements, tâches à heure fixe, et tâches sans heure. */
  const loads = new Map<DayKey, number>();
  const loadOf = (day: DayKey) => {
    const known = loads.get(day);
    if (known !== undefined) return known;
    const untimed = tasks.filter((task) => task.due_date === day && !task.due_time);
    const load =
      total(merge([...eventSpans(day), ...taskSpans(day)], dayStart, dayEnd)) +
      untimed.reduce((sum, task) => sum + lengthOf(task), 0);
    loads.set(day, load);
    return load;
  };
  const available = Math.round(window * FILL);
  /** Premier jour après `day` où la tâche tient ; il compte ensuite comme pris. */
  const firstDayWithRoom = (day: DayKey, length: number): DayKey | null => {
    for (let next = addDays(day, 1); next <= addDays(today, HORIZON_DAYS); next = addDays(next, 1)) {
      if (loadOf(next) + length > available) continue;
      loads.set(next, loadOf(next) + length);
      return next;
    }
    return null;
  };

  // 3. Jours à venir trop chargés : on allège par les tâches les moins prioritaires, sans toucher aux répétitions.
  // Calculé avant de reporter quoi que ce soit : un report ne doit jamais aller sur un jour plein.
  const overloads: Organization['overloads'] = [];
  const relief: Suggestion[] = [];
  for (let day = addDays(today, 1); day <= addDays(today, WATCHED_DAYS); day = addDays(day, 1)) {
    const minutes = loadOf(day);
    if (minutes <= available) continue;
    overloads.push({ day, minutes, available });
    const movable = tasks
      .filter((task) => task.due_date === day && !task.due_time && !task.repeat && task.priority < 2)
      .filter((task) => !refused.has(`overload-${task.id}-${day}`))
      .sort((a, b) => a.priority - b.priority || lengthOf(b) - lengthOf(a) || b.id - a.id);
    for (const task of movable) {
      if (loadOf(day) <= available) break;
      const next = firstDayWithRoom(day, lengthOf(task));
      if (!next) break;
      loads.set(day, loadOf(day) - lengthOf(task));
      relief.push({ kind: 'move', key: `overload-${task.id}-${day}`, until: day, task, day: next, reason: 'overload' });
    }
  }

  let postponed = 0;
  for (const task of pool) {
    const key = `task-${task.id}-${today}`;
    // Une tâche refusée garde sa place actuelle et ne réserve rien.
    if (refused.has(key)) continue;
    const length = lengthOf(task);
    const late = isMissed(task);
    const start = firstSlot(busyToday, from, dayEnd, length);
    if (start !== null) {
      busyToday.push({ start, end: start + length });
      suggest({ kind: 'place', key, until: today, task, day: today, time: fromMinutes(start), late });
      continue;
    }
    if (postponed === MAX_MOVES) continue;
    const day = firstDayWithRoom(today, length);
    if (day) postponed += 1;
    if (day) suggest({ kind: 'move', key, until: today, task, day, reason: late ? 'late' : 'full' });
  }
  suggestions.push(...relief);

  // 4. Oublis : idées sans date importantes ou anciennes, et rendez-vous importants sans rappel.
  const undated = tasks
    .filter(
      (task) =>
        task.due_date === null &&
        (task.priority > 0 || input.now - task.created_at >= FORGOTTEN_DAYS * DAY_MS) &&
        !refused.has(`undated-${task.id}`),
    )
    .sort((a, b) => b.priority - a.priority || a.created_at - b.created_at || a.id - b.id)
    .slice(0, MAX_UNDATED);
  for (const task of undated) {
    const day = firstDayWithRoom(today, lengthOf(task));
    if (!day) break;
    suggest({
      kind: 'move', key: `undated-${task.id}`, until: addDays(today, FORGOTTEN_DAYS), task, day, reason: 'undated',
    });
  }
  for (const task of tasks) {
    // Demain seulement : celles d'aujourd'hui sont déjà en haut de l'accueil.
    if (task.priority < 2 || task.due_date !== addDays(today, 1) || !task.due_time) continue;
    if (task.reminder_minutes !== null) continue;
    suggest({ kind: 'remind', key: `remind-${task.id}-${task.due_date}-${task.due_time}`, until: task.due_date, task });
  }

  let moves = 0;
  return {
    suggestions: suggestions.filter((suggestion) => suggestion.kind !== 'move' || (moves += 1) <= MAX_MOVES),
    freeMinutes,
    neededMinutes,
    overloads,
  };
}

/** Résumé d'une ligne : « 1 conflit · 2 en retard · 3 à placer ». Vide s'il n'y a rien à proposer. */
export function describe({ suggestions }: Organization): string {
  const count = (test: (suggestion: Suggestion) => boolean) => suggestions.filter(test).length;
  const conflicts = count(({ kind }) => kind === 'conflict');
  const late = count((item) => (item.kind === 'place' && item.late) || (item.kind === 'move' && item.reason === 'late'));
  const place = count((item) => item.kind === 'place' && !item.late);
  const move = count((item) => item.kind === 'move' && (item.reason === 'full' || item.reason === 'overload'));
  const forgotten = count((item) => item.kind === 'remind' || (item.kind === 'move' && item.reason === 'undated'));
  return [
    conflicts > 0 && `${conflicts} conflit${conflicts > 1 ? 's' : ''}`,
    late > 0 && `${late} en retard`,
    place > 0 && `${place} à placer`,
    move > 0 && `${move} à reporter`,
    forgotten > 0 && `${forgotten} à ne pas oublier`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Heure de fin proposée pour une tâche, pour l'affichage. */
export const placeEnd = ({ time, task }: SuggestionOf<'place'>, taskMinutes: number) =>
  endAfter(time, task.duration ?? taskMinutes);
