import { migrate } from '@/database/migrations';
import { createTestDb } from '@/database/testDb';
import type { Db } from '@/database/types';
import { layoutDay } from '@/features/agenda/layout';
import {
  detachOccurrence,
  getNextEvent,
  listDayMarks,
  listEventsBetween,
  saveEvent,
  type EventInput,
} from '@/features/agenda/repository';
import { beginTimer, finishTimer, getFocusResult } from '@/features/focus/repository';
import { startTimer } from '@/features/focus/timer';
import { saveHabit, setHabitDone } from '@/features/habits/repository';
import { computeBestStreak } from '@/features/habits/streak';
import { search } from '@/features/search/repository';
import { getHabitRates } from '@/features/stats/repository';
import { parseQuickTask } from '@/features/tasks/quickParse';
import {
  countTasks,
  getTask,
  listSubtasks,
  listTasks,
  moveTasks,
  saveTask,
  saveTaskWithSubtasks,
  setTaskDone,
  type TaskInput,
} from '@/features/tasks/repository';
import { createBackup, parseBackup, restoreBackup } from '@/services/backup';
import { planReminders } from '@/services/reminderPlan';
import { occurrenceFrom, occurrencesBetween } from '@/utils/recurrence';

const TODAY = '2026-12-29'; // un mardi
const NOW = new Date(2026, 11, 29, 9, 0).getTime();
const task = (input: Partial<TaskInput>): TaskInput => ({
  title: 'Tâche',
  notes: '',
  priority: 0,
  due_date: null,
  due_time: null,
  reminder_minutes: null,
  project_id: null,
  repeat: null,
  ...input,
});
const event = (input: Partial<EventInput>): EventInput => ({
  title: 'Événement',
  notes: '',
  location: '',
  color: '#9887EF',
  day: TODAY,
  start_time: null,
  end_time: null,
  reminder_minutes: null,
  repeat: null,
  repeat_until: null,
  ...input,
});
const habit = { name: 'Lire', icon: 'book', color: '#9887EF', weekdays: '1111111', reminder_time: null };

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

test('la mise à jour depuis la version 1 garde toutes les données', async () => {
  const old = await createTestDb(1);
  await old.execAsync(`
    INSERT INTO projects (id, name, color, created_at) VALUES (1, 'Site', '#338CED', 1);
    INSERT INTO tasks (id, title, priority, due_date, project_id, created_at) VALUES (1, 'Ancienne', 2, '${TODAY}', 1, 1);
    INSERT INTO events (id, title, color, day, start_time, created_at) VALUES (1, 'Réunion', '#9887EF', '${TODAY}', '10:00', 1);
    INSERT INTO habits (id, name, icon, color, weekdays, start_day, created_at) VALUES (1, 'Lire', 'book', '#9887EF', '1111111', '${TODAY}', 1);
    INSERT INTO habit_logs VALUES (1, '${TODAY}');
    INSERT INTO focus_sessions (day, started_at, ended_at, duration_seconds, task_id) VALUES ('${TODAY}', 1, 2, 1500, 1);
    INSERT INTO settings VALUES ('focus_minutes', '45');`);
  await migrate(old);
  expect(await getTask(old, 1)).toMatchObject({ title: 'Ancienne', project_name: 'Site', repeat: null });
  expect(await listEventsBetween(old, TODAY, TODAY)).toMatchObject([{ title: 'Réunion', start_time: '10:00' }]);
  for (const table of ['habits', 'habit_logs', 'focus_sessions', 'settings']) {
    expect(await old.getAllAsync(`SELECT * FROM ${table}`)).toHaveLength(1);
  }
});

describe('répétitions', () => {
  test('calcule les occurrences, y compris en fin de mois', () => {
    expect(occurrencesBetween('2026-01-31', 'monthly', '2026-02-01', '2026-04-30')).toEqual([
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
    expect(occurrenceFrom('2024-02-29', 'yearly', '2026-01-01')).toBe('2026-02-28');
    expect(occurrenceFrom('2024-02-29', 'yearly', '2026-03-01')).toBe('2027-02-28');
    expect(occurrenceFrom('2026-12-25', 'weekdays', '2026-12-26')).toBe('2026-12-28');
    expect(occurrencesBetween('2026-12-01', 'weekly', '2026-12-10', TODAY)).toEqual([
      '2026-12-15',
      '2026-12-22',
      TODAY,
    ]);
    expect(occurrencesBetween('2027-01-05', 'daily', '2026-12-01', '2026-12-31')).toEqual([]);
    // Semaine du changement d'heure.
    expect(occurrencesBetween('2026-03-26', 'weekly', '2026-03-27', '2026-04-10')).toEqual([
      '2026-04-02',
      '2026-04-09',
    ]);
  });

  test('cocher une tâche répétée crée la suivante, décocher la retire', async () => {
    await saveTaskWithSubtasks(
      db,
      null,
      task({ title: 'Loyer', due_date: '2026-10-31', repeat: 'monthly' }),
      [{ title: 'Virement', done: true }],
      NOW,
    );
    await setTaskDone(db, 1, true, NOW);
    const [next] = await listTasks(db, 'upcoming', TODAY);
    expect(next).toMatchObject({ title: 'Loyer', due_date: '2026-12-31', repeat: 'monthly' });
    expect(await listSubtasks(db, next!.id)).toMatchObject([{ title: 'Virement', done: false }]);
    await setTaskDone(db, 1, false, NOW);
    expect(await getTask(db, next!.id)).toBeNull();
    expect(await getTask(db, 1)).toMatchObject({ completed_at: null, repeat: 'monthly' });
  });

  test('un report ne décale pas le rythme', async () => {
    await saveTask(db, null, task({ due_date: '2026-12-28', repeat: 'weekly' }), NOW);
    await moveTasks(db, [1], TODAY);
    await setTaskDone(db, 1, true, NOW);
    expect((await listTasks(db, 'upcoming', TODAY))[0]?.due_date).toBe('2027-01-04');
  });

  test('événements répétés : occurrences, fin, exception et prochain', async () => {
    const weekly = event({
      title: 'Sport',
      day: '2026-12-15',
      start_time: '18:00',
      repeat: 'weekly',
      repeat_until: '2027-01-12',
      reminder_minutes: 1440,
    });
    await saveEvent(db, null, weekly, NOW);
    const days = async () => (await listEventsBetween(db, TODAY, '2027-02-01')).map((row) => `${row.title} ${row.day}`);
    expect(await days()).toEqual([`Sport ${TODAY}`, 'Sport 2027-01-05', 'Sport 2027-01-12']);
    await detachOccurrence(db, 1, '2027-01-05', { ...weekly, title: 'Piscine', day: '2027-01-06' }, NOW);
    expect(await days()).toEqual([`Sport ${TODAY}`, 'Piscine 2027-01-06', 'Sport 2027-01-12']);
    expect((await getNextEvent(db, TODAY, '19:00'))?.title).toBe('Piscine');
    expect(await listDayMarks(db, TODAY, '2027-01-31')).toHaveLength(3);
    const plan = await planReminders(db, NOW);
    expect(plan.map((item) => [item.id, item.body])).toEqual([
      ['myday-event-2', 'Événement demain à 18:00'],
      ['myday-event-1-2027-01-12', 'Événement demain à 18:00'],
    ]);
  });
});

test('sous-tâches : enregistrées, comptées et remplacées', async () => {
  await saveTaskWithSubtasks(
    db,
    null,
    task({}),
    [
      { title: 'a', done: true },
      { title: ' ', done: false },
      { title: 'b', done: false },
    ],
    NOW,
  );
  expect(await getTask(db, 1)).toMatchObject({ subtasks_total: 2, subtasks_done: 1 });
  await saveTaskWithSubtasks(db, 1, task({}), [{ title: 'b', done: true }], NOW);
  expect(await listSubtasks(db, 1)).toMatchObject([{ title: 'b', done: true }]);
  expect(await countTasks(db, TODAY)).toEqual({ today: 0, upcoming: 0, undated: 1, done: 0 });
});

describe('saisie rapide', () => {
  const parse = (text: string) => parseQuickTask(text, TODAY);
  test.each([
    ['Appeler Paul demain à 14h30 !!', { title: 'Appeler Paul', date: '2026-12-30', time: '14:30', priority: 2 }],
    ['Dentiste jeudi 9h15', { title: 'Dentiste', date: '2026-12-31', time: '09:15' }],
    ['Payer le loyer le 1er janvier', { title: 'Payer le loyer', date: '2027-01-01', time: null }],
    ['Rendre le dossier 15/02', { title: 'Rendre le dossier', date: '2027-02-15' }],
    ['Sortir les poubelles tous les mardis', { title: 'Sortir les poubelles', date: TODAY, repeat: 'weekly' }],
    ['Vitamines tous les jours à 8h', { title: 'Vitamines', date: TODAY, time: '08:00', repeat: 'daily' }],
    ['Réviser après-demain', { title: 'Réviser', date: '2026-12-31' }],
    ['Courir 2h', { title: 'Courir 2h', date: null, time: null }],
    ['Ranger 31/02', { title: 'Ranger 31/02', date: null }],
    ['Mardi prochain : bilan', { title: ': bilan', date: '2027-01-05' }],
    ['Lire le chapitre à 25h', { title: 'Lire le chapitre à 25h', time: null }],
  ])('%s', (text, expected) => expect(parse(text)).toMatchObject(expected));

  test('un élément refusé reste dans le titre', () => {
    expect(parseQuickTask('Film demain', TODAY, new Set(['date']))).toMatchObject({ title: 'Film demain', date: null });
  });
});

test('agenda : les événements qui se chevauchent sont côte à côte', () => {
  const at = (start_time: string, end_time: string | null) => ({ start_time, end_time });
  const slots = layoutDay([at('09:00', '11:00'), at('10:00', '12:00'), at('11:00', '11:10'), at('14:00', null)]);
  expect(slots.map(({ start, end, column, columns }) => [start, end, column, columns])).toEqual([
    [540, 660, 0, 2],
    [600, 720, 1, 2],
    [660, 690, 0, 2],
    [840, 900, 0, 1],
  ]);
});

test('habitudes : meilleure série et taux de réussite', async () => {
  expect(computeBestStreak('1111111', new Set(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-28']), TODAY)).toBe(
    3,
  );
  expect(computeBestStreak('1000000', new Set(['2026-12-21', '2026-12-28']), TODAY)).toBe(2);
  expect(computeBestStreak('1111111', new Set(), TODAY)).toBe(0);
  await saveHabit(db, null, habit, '2026-12-28', NOW);
  await setHabitDone(db, 1, TODAY, true);
  expect(await getHabitRates(db, TODAY, 30)).toMatchObject([{ planned: 2, done: 1 }]);
});

test('le rappel d’une habitude déjà faite ne sonne pas aujourd’hui', async () => {
  await saveHabit(db, null, { ...habit, weekdays: '0100000', reminder_time: '18:00' }, TODAY, NOW);
  expect((await planReminders(db, NOW))[0]?.trigger).toMatchObject({ kind: 'weekly', weekday: 3 });
  await setHabitDone(db, 1, TODAY, true);
  expect((await planReminders(db, NOW))[0]?.trigger).toEqual({
    kind: 'date',
    at: new Date(2027, 0, 5, 18, 0).getTime(),
  });
});

test('la fin d’une session garde un résultat à afficher', async () => {
  const timer = startTimer('focus', 25 * 60_000, null, NOW);
  await beginTimer(db, timer);
  await finishTimer(db, timer, NOW + 25 * 60_000);
  expect(await getFocusResult(db)).toMatchObject({ phase: 'focus', seconds: 1500 });
  await beginTimer(db, startTimer('break', 5 * 60_000, null, NOW));
  expect(await getFocusResult(db)).toBeNull();
});

test('recherche sans tenir compte des accents ni des majuscules', async () => {
  await saveTask(db, null, task({ title: 'Inscription à l’École' }), NOW);
  await saveEvent(db, null, event({ title: 'Réunion', location: 'École Jean Moulin' }), NOW);
  expect((await search(db, 'ecole')).map((row) => row.kind).sort()).toEqual(['event', 'task']);
  expect(await search(db, 'ecole moulin')).toHaveLength(1);
  expect(await search(db, '  ')).toEqual([]);
});

describe('sauvegarde', () => {
  test('restaure exactement les mêmes données', async () => {
    await saveTaskWithSubtasks(
      db,
      null,
      task({ title: "L'été", due_date: TODAY, repeat: 'daily' }),
      [{ title: 'a', done: true }],
      NOW,
    );
    await setTaskDone(db, 1, true, NOW);
    await saveEvent(db, null, event({ repeat: 'weekly' }), NOW);
    await saveHabit(db, null, habit, TODAY, NOW);
    await setHabitDone(db, 1, TODAY, true);
    const content = await createBackup(db, new Date(NOW));
    const other = await createTestDb();
    await saveTask(other, null, task({ title: 'remplacée' }), NOW);
    await restoreBackup(other, parseBackup(content));
    expect(await createBackup(other, new Date(NOW))).toBe(content);
  });

  test('refuse un mauvais fichier et ne modifie rien si une ligne est invalide', async () => {
    expect(() => parseBackup('bonjour')).toThrow("n'est pas une sauvegarde");
    expect(() => parseBackup('{"app":"autre"}')).toThrow("n'est pas une sauvegarde");
    expect(() => parseBackup('{"app":"myday","schema":99,"tables":{}}')).toThrow('plus récente');
    await saveTask(db, null, task({ title: 'À garder' }), NOW);
    const broken = parseBackup('{"app":"myday","schema":2,"tables":{"tasks":[{"id":1,"title":null}]}}');
    await expect(restoreBackup(db, broken)).rejects.toThrow();
    expect((await getTask(db, 1))?.title).toBe('À garder');
  });
});
