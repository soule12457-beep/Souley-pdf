import { migrate, SCHEMA_VERSION } from '@/database/migrations';
import { createTestDb } from '@/database/testDb';
import type { Db } from '@/database/types';
import {
  getEvent, listDayMarks, listEventsBetween, moveEvent, saveEvent, undoMove, type AgendaEvent, type EventInput,
} from '@/features/agenda/repository';
import { HABIT_ICON_GROUPS, habitIcon, quickIcons } from '@/features/habits/icons';
import {
  describe as summary, findConflicts, findOverlaps, organize, type OpenTask, type OrganizeInput, type Suggestion,
} from '@/features/organize/engine';
import { forgetRefusal, getOrganization, placementOf, refuse } from '@/features/organize/repository';
import { getTask, placeTasks, saveTask, setTaskDone, type TaskInput } from '@/features/tasks/repository';
import { createBackup, parseBackup, restoreBackup } from '@/services/backup';
import { itemColors, toTone } from '@/theme';
import { addDays, toMinutes } from '@/utils/dates';

const TODAY = '2027-01-06';
const TOMORROW = '2027-01-07';
const NOW = new Date(2027, 0, 6, 9, 0).getTime();

let nextId = 1;
const task = (changes: Partial<OpenTask> = {}): OpenTask => ({
  id: nextId++, title: 'Tâche', priority: 0, due_date: TODAY, due_time: null, duration: null, repeat: null,
  reminder_minutes: null, created_at: NOW, ...changes,
});
const event = (start_time: string | null, end_time: string | null, changes: Partial<AgendaEvent> = {}): AgendaEvent => ({
  id: nextId++, title: 'Événement', notes: '', location: '', color: '#9887EF', tone: null, day: TODAY, start_time,
  end_time, reminder_minutes: null, repeat: null, repeat_until: null, ...changes,
});
const run = (changes: Partial<OrganizeInput> = {}) =>
  organize({
    today: TODAY, minute: '09:00', events: [], tasks: [], dayStart: '08:00', dayEnd: '21:00', taskMinutes: 30,
    refused: new Set(), now: NOW, ...changes,
  });
const places = (suggestions: Suggestion[]) =>
  suggestions.flatMap((item) => (item.kind === 'place' ? [[item.task.title, item.time]] : []));

beforeEach(() => {
  nextId = 1;
});

describe('conflits', () => {
  test('deux événements qui se touchent ne sont pas en conflit', () => {
    expect(findConflicts([event('10:00', '11:00'), event('11:00', '12:00')])).toEqual([]);
    expect(findConflicts([event(null, null), event('10:00', '11:00')])).toEqual([]);
    expect(findConflicts([event('10:00', '11:00'), event('10:30', '12:00', { day: TOMORROW })])).toEqual([]);
    expect(findConflicts([event('10:00', '11:00'), event('10:30', '12:00')])).toHaveLength(1);
    // Sans heure de fin : conflit seulement si l'instant tombe dans un autre événement.
    expect(findConflicts([event('10:00', '11:00'), event('10:59', null)])).toHaveLength(1);
    expect(findConflicts([event('10:00', null), event('10:30', '11:00')])).toEqual([]);
  });

  test('un événement ne se chevauche pas lui-même quand on le modifie', () => {
    const existing = event('10:00', '11:00');
    expect(findOverlaps([existing], { start_time: '10:15', end_time: '11:30' }, existing.id)).toEqual([]);
    expect(findOverlaps([existing], { start_time: '10:15', end_time: '11:30' })).toEqual([existing]);
  });

  test('propose la première place libre, sans créer un autre conflit', () => {
    const { suggestions } = run({
      events: [event('10:00', '11:00'), event('10:30', '11:30', { title: 'B' }), event('12:00', '14:00')],
    });
    expect(suggestions).toMatchObject([{ kind: 'conflict', event: { title: 'B' }, to: { start_time: '14:15' } }]);
  });

  test('déplace l’événement isolé plutôt que la série, et signale la série une seule fois', () => {
    const series = [0, 1, 2].map((n) =>
      event('10:30', '11:30', { id: 90, title: 'Cours', repeat: 'daily', day: addDays(TODAY, n) }));
    const alone = [0, 1].map((n) => event('10:00', '11:00', { title: `Seul ${n}`, day: addDays(TODAY, n) }));
    const { suggestions } = run({ events: [...series, ...alone] });
    expect(suggestions).toHaveLength(2);
    expect(suggestions).toMatchObject([{ event: { title: 'Seul 0' } }, { event: { title: 'Seul 1' } }]);
    const both = [0, 1, 2].flatMap((n) => [
      event('10:00', '11:00', { id: 80, repeat: 'daily', day: addDays(TODAY, n) }),
      event('10:30', '11:30', { id: 90, repeat: 'daily', day: addDays(TODAY, n) }),
    ]);
    expect(run({ events: both }).suggestions).toHaveLength(1);
  });

  test('ni les conflits finis, ni un événement déjà commencé ne sont déplacés', () => {
    const events = [event('10:00', '12:00', { title: 'En cours' }), event('11:30', '12:30', { title: 'Après' })];
    expect(run({ events, minute: '13:00' }).suggestions).toEqual([]);
    expect(run({ events, minute: '11:45' }).suggestions).toMatchObject([{ kind: 'conflict', to: null }]);
  });
});

describe('planning du jour', () => {
  test('les plus importantes d’abord, autour des événements, avec une respiration', () => {
    const { suggestions } = run({
      events: [event('10:00', '11:00')],
      tasks: [task({ title: 'Normale' }), task({ title: 'Haute', priority: 2, duration: 60 })],
    });
    expect(places(suggestions)).toEqual([['Haute', '09:00'], ['Normale', '11:15']]);
  });

  test('jamais deux choses en même temps, jamais avant maintenant ni après la fin de journée', () => {
    const events = [event('09:30', '10:15'), event('13:00', null), event('16:40', '18:05')];
    const tasks = Array.from({ length: 30 }, (_, index) =>
      task({ priority: (index % 3) as 0 | 1 | 2, duration: [15, 45, 90, null][index % 4]! }));
    const { suggestions } = run({ events, tasks, minute: '09:07' });
    const spans = [
      ...events.map((item) => [toMinutes(item.start_time!), item.end_time ? toMinutes(item.end_time) : toMinutes(item.start_time!) + 60]),
      ...suggestions.flatMap((item) =>
        item.kind === 'place' ? [[toMinutes(item.time), toMinutes(item.time) + (item.task.duration ?? 30)]] : []),
    ].sort((a, b) => a[0]! - b[0]!);
    expect(spans.length).toBeGreaterThan(6);
    for (const [index, [start, end]] of spans.entries()) {
      expect(start).toBeGreaterThanOrEqual(toMinutes('09:07'));
      expect(end).toBeLessThanOrEqual(toMinutes('21:00'));
      if (index > 0) expect(start).toBeGreaterThanOrEqual(spans[index - 1]![1]!);
    }
    expect(run({ events, tasks, minute: '09:07' }).suggestions).toEqual(suggestions);
  });

  test('en retard : aujourd’hui si possible, sinon un prochain jour', () => {
    const late = task({ title: 'Vieille', due_date: '2027-01-02' });
    expect(run({ tasks: [late] }).suggestions).toMatchObject([{ kind: 'place', time: '09:00', late: true }]);
    expect(run({ tasks: [late], minute: '20:45' }).suggestions).toMatchObject([
      { kind: 'move', day: TOMORROW, reason: 'late' },
    ]);
  });

  test('une tâche à heure fixe reste en place tant que son heure n’est pas passée', () => {
    const fixed = task({ due_time: '10:00' });
    expect(run({ tasks: [fixed] }).suggestions).toEqual([]);
    expect(run({ tasks: [fixed], minute: '11:00' }).suggestions).toMatchObject([{ kind: 'place', late: true }]);
  });

  test('journée trop chargée : le surplus est proposé pour un jour qui a de la place', () => {
    const tasks = Array.from({ length: 6 }, () => task({ duration: 180 }));
    const full = event('08:00', '20:30', { day: TOMORROW });
    const { suggestions, freeMinutes, neededMinutes } = run({ tasks, events: [full] });
    expect([freeMinutes, neededMinutes]).toEqual([720, 1080]);
    const moves = suggestions.filter((item) => item.kind === 'move');
    expect(moves.length).toBeGreaterThan(0);
    for (const move of moves) expect(move.day > TOMORROW).toBe(true);
  });

  test('jour à venir surchargé : on retire le moins important, jamais le prioritaire ni le répété', () => {
    const at = { due_date: TOMORROW, duration: 240 } as const;
    const { suggestions, overloads } = run({
      tasks: [
        task({ ...at, title: 'Haute', priority: 2 }), task({ ...at, title: 'Répétée', repeat: 'daily' }),
        task({ ...at, title: 'Normale' }),
      ],
    });
    expect(overloads).toMatchObject([{ day: TOMORROW, minutes: 720 }]);
    expect(suggestions).toMatchObject([{ kind: 'move', reason: 'overload', task: { title: 'Normale' }, day: '2027-01-08' }]);
  });
});

test('oublis : idées importantes ou anciennes, et rendez-vous important sans rappel', () => {
  const { suggestions } = run({
    tasks: [
      task({ title: 'Récente', due_date: null }),
      task({ title: 'Importante', due_date: null, priority: 2 }),
      task({ title: 'Ancienne', due_date: null, created_at: NOW - 15 * 86_400_000 }),
      task({ title: 'Examen', due_date: TOMORROW, due_time: '10:00', priority: 2 }),
      task({ title: 'Prévenu', due_date: TOMORROW, due_time: '10:00', priority: 2, reminder_minutes: 30 }),
    ],
  });
  expect(suggestions.map((item) => item.kind !== 'conflict' && [item.kind, item.task.title])).toEqual([
    ['move', 'Importante'], ['move', 'Ancienne'], ['remind', 'Examen'],
  ]);
  expect(summary({ suggestions, freeMinutes: 0, neededMinutes: 0, overloads: [] })).toBe('3 à ne pas oublier');
  expect(summary(run())).toBe('');
});

describe('dans la base', () => {
  let db: Db;
  const input = (changes: Partial<TaskInput> = {}): TaskInput => ({
    title: 'Courses', notes: '', priority: 0, due_date: '2027-01-04', due_time: null, reminder_minutes: null,
    project_id: null, repeat: null, ...changes,
  });
  const eventInput = (changes: Partial<EventInput> = {}): EventInput => ({
    title: 'Cours', notes: '', location: '', color: '#9887EF', day: TODAY, start_time: '10:00', end_time: '11:00',
    reminder_minutes: null, repeat: null, repeat_until: null, ...changes,
  });
  beforeEach(async () => {
    jest.useFakeTimers({ now: NOW });
    db = await createTestDb();
  });
  afterEach(() => jest.useRealTimers());

  test('regarder les propositions ne change rien ; accepter puis annuler remet tout', async () => {
    const id = await saveTask(db, null, input({ duration: 45 }), NOW);
    const before = await getTask(db, id);
    const { suggestions } = await getOrganization(db, TODAY, '09:00');
    expect(await getTask(db, id)).toEqual(before);
    const previous = await placeTasks(db, [placementOf(suggestions[0]!, 10)!]);
    expect(await getTask(db, id)).toMatchObject({ due_date: TODAY, due_time: '09:00', reminder_minutes: 10, duration: 45 });
    expect((await getOrganization(db, TODAY, '09:00')).suggestions).toEqual([]);
    await placeTasks(db, previous);
    expect(await getTask(db, id)).toEqual(before);
  });

  test('un refus tient la journée, s’annule, et se périme', async () => {
    await saveTask(db, null, input(), NOW);
    const [suggestion] = (await getOrganization(db, TODAY, '09:00')).suggestions;
    await refuse(db, suggestion!, TODAY);
    expect((await getOrganization(db, TODAY, '12:00')).suggestions).toEqual([]);
    expect((await getOrganization(db, TOMORROW, '09:00')).suggestions).toHaveLength(1);
    await forgetRefusal(db, suggestion!.key);
    expect((await getOrganization(db, TODAY, '12:00')).suggestions).toHaveLength(1);
  });

  test('conflit accepté puis annulé', async () => {
    await saveEvent(db, null, eventInput(), NOW);
    await saveEvent(db, null, eventInput({ title: 'Dentiste', start_time: '10:30', end_time: '11:30', tone: '#DB4040' }), NOW);
    const before = await listEventsBetween(db, TODAY, TODAY);
    const [conflict] = (await getOrganization(db, TODAY, '09:00')).suggestions;
    if (conflict?.kind !== 'conflict') throw new Error('conflit attendu');
    const undo = await moveEvent(db, conflict.event, conflict.to!, 'one', NOW);
    expect(await getEvent(db, 2)).toMatchObject({ start_time: '11:15', end_time: '12:15', tone: '#DB4040' });
    expect((await getOrganization(db, TODAY, '09:00')).suggestions).toEqual([]);
    await undoMove(db, undo!, NOW);
    expect(await listEventsBetween(db, TODAY, TODAY)).toEqual(before);
  });

  test('couleur : gardée en détachant un jour d’une série, à l’annulation et sur les repères', async () => {
    await saveEvent(db, null, eventInput({ repeat: 'daily', tone: '#3D9F4B' }), NOW);
    const [, second] = await listEventsBetween(db, TODAY, TOMORROW);
    const undo = await moveEvent(db, second!, { day: TOMORROW, start_time: '15:00' }, 'one', NOW);
    expect((await listEventsBetween(db, TOMORROW, TOMORROW))[0]).toMatchObject({ start_time: '15:00', tone: '#3D9F4B' });
    await undoMove(db, undo!, NOW);
    await saveEvent(db, null, eventInput(), NOW);
    expect(await listDayMarks(db, TODAY, TODAY)).toMatchObject([{ events: 2 }]);
    expect(new Set((await listDayMarks(db, TODAY, TODAY))[0]!.tones)).toEqual(new Set(['#3D9F4B', null]));
  });

  test('une tâche répétée garde sa durée', async () => {
    const id = await saveTask(db, null, input({ due_date: TODAY, repeat: 'daily', duration: 20 }), NOW);
    await setTaskDone(db, id, true, NOW);
    expect(await db.getFirstAsync('SELECT due_date, duration FROM tasks WHERE completed_at IS NULL')).toEqual({
      due_date: TOMORROW, duration: 20,
    });
  });

  test('mise à jour depuis la 2.5 et sauvegarde : rien n’est perdu, les anciens événements restent violets', async () => {
    const old = await createTestDb(3);
    await old.execAsync(`
      INSERT INTO events (id, title, color, day, start_time, created_at) VALUES (1, 'Ancien', '#E76624', '${TODAY}', '10:00', 1);
      INSERT INTO tasks (id, title, priority, created_at) VALUES (1, 'Ancienne', 2, 1);
    `);
    await migrate(old);
    expect(SCHEMA_VERSION).toBe(4);
    expect(await getEvent(old, 1)).toMatchObject({ title: 'Ancien', color: '#E76624', tone: null });
    expect(await getTask(old, 1)).toMatchObject({ title: 'Ancienne', priority: 2, duration: null });
    await saveEvent(old, null, eventInput({ tone: '#338CED' }), NOW);
    await restoreBackup(db, parseBackup(await createBackup(old, new Date(NOW))));
    expect((await listEventsBetween(db, TODAY, TODAY)).map((item) => item.tone)).toEqual([null, '#338CED']);
  });
});

test('icônes et couleurs : noms uniques, anciens choix toujours valables', () => {
  const names = HABIT_ICON_GROUPS.flatMap((group) => group.icons.map((icon) => icon.name));
  expect(new Set(names).size).toBe(names.length);
  for (const name of names) {
    expect(quickIcons(name).map((icon) => icon.name)).toContain(name);
    expect(new Set(quickIcons(name)).size).toBe(12);
  }
  expect(habitIcon('inconnue')).toBe('star');
  for (const value of ['#9887EF', '#E76624', '#00A888', '#D28E05', '#E24D8B', '#338CED']) {
    expect(itemColors.some((color) => color.value === value)).toBe(true);
  }
  expect([toTone('#9887EF'), toTone('#DB4040')]).toEqual([null, '#DB4040']);
});
