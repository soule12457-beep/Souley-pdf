import { migrate } from '@/database/migrations';
import { createTestDb } from '@/database/testDb';
import type { Db } from '@/database/types';
import { getNextEvent, listDayMarks, saveEvent, type EventInput } from '@/features/agenda/repository';
import { deleteHabit, listHabits, saveHabit, setHabitDone } from '@/features/habits/repository';
import { computeStreak } from '@/features/habits/streak';
import { deleteProject, getProject, listProjects, saveProject } from '@/features/projects/repository';
import { getStats } from '@/features/stats/repository';
import {
  deleteTask, getTask, listTasks, listTodayTasks, saveTask, setTaskDone, type TaskInput,
} from '@/features/tasks/repository';
import { finishTimer, storeTimer } from '@/features/focus/repository';
import { startTimer } from '@/features/focus/timer';
import { planReminders } from '@/services/reminderPlan';

const TODAY = '2026-12-29'; // un mardi
const NOW = new Date(2026, 11, 29, 9, 0).getTime();

const task = (input: Partial<TaskInput>): TaskInput => ({
  title: 'Tâche', notes: '', priority: 0, due_date: null, due_time: null,
  reminder_minutes: null, project_id: null, repeat: null, ...input,
});
const event = (input: Partial<EventInput>): EventInput => ({
  title: 'Événement', notes: '', location: '', color: '#9887EF', day: TODAY,
  start_time: null, end_time: null, reminder_minutes: null,
  repeat: null, repeat_until: null, ...input,
});

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

test('relancer les migrations conserve les données', async () => {
  await saveTask(db, null, task({ title: 'À garder' }), NOW);
  await migrate(db);
  expect((await getTask(db, 1))?.title).toBe('À garder');
});

describe('tâches', () => {
  test('classe les tâches par filtre et garde les retards dans Aujourd’hui', async () => {
    await saveTask(db, null, task({ title: 'retard', due_date: '2026-12-20' }), NOW);
    await saveTask(db, null, task({ title: 'jour', due_date: TODAY }), NOW);
    await saveTask(db, null, task({ title: 'futur', due_date: '2027-01-02' }), NOW);
    await saveTask(db, null, task({ title: 'sans date' }), NOW);
    const titles = async (filter: Parameters<typeof listTasks>[1]) =>
      (await listTasks(db, filter, TODAY)).map((row) => row.title);
    expect(await titles('today')).toEqual(['retard', 'jour']);
    expect(await titles('upcoming')).toEqual(['futur']);
    expect(await titles('undated')).toEqual(['sans date']);

    await setTaskDone(db, 1, true, NOW);
    expect(await titles('today')).toEqual(['jour']);
    expect(await titles('done')).toEqual(['retard']);
    expect((await listTodayTasks(db, TODAY)).map((row) => row.title)).toEqual(['jour', 'retard']);
    await setTaskDone(db, 1, false, NOW);
    expect(await titles('done')).toEqual([]);
  });

  test('modifie, nettoie et supprime', async () => {
    await saveTask(db, null, task({ title: "  L'été  " }), NOW);
    expect((await getTask(db, 1))?.title).toBe("L'été");
    // Une heure ou un rappel sans date n'a pas de sens : ils sont retirés.
    await saveTask(db, 1, task({ title: 'x', due_time: '10:00', reminder_minutes: 5 }), NOW);
    expect(await getTask(db, 1)).toMatchObject({ due_time: null, reminder_minutes: null });
    await deleteTask(db, 1);
    expect(await getTask(db, 1)).toBeNull();
  });
});

describe('agenda', () => {
  test('trouve le prochain événement, y compris celui en cours', async () => {
    await saveEvent(db, null, event({ title: 'passé', start_time: '07:00', end_time: '08:00' }), NOW);
    await saveEvent(db, null, event({ title: 'demain', day: '2026-12-30', start_time: '08:00' }), NOW);
    expect((await getNextEvent(db, TODAY, '09:00'))?.title).toBe('demain');
    await saveEvent(db, null, event({ title: 'en cours', start_time: '08:30', end_time: '10:00' }), NOW);
    expect((await getNextEvent(db, TODAY, '09:00'))?.title).toBe('en cours');
  });

  test('marque les jours avec événements et tâches ouvertes', async () => {
    await saveEvent(db, null, event({}), NOW);
    await saveTask(db, null, task({ due_date: TODAY }), NOW);
    await saveTask(db, null, task({ due_date: TODAY }), NOW);
    await setTaskDone(db, 2, true, NOW);
    expect(await listDayMarks(db, '2026-12-01', '2026-12-31')).toEqual([{ day: TODAY, events: 1, tasks: 1 }]);
  });
});

describe('habitudes', () => {
  test('calcule la série', () => {
    const daily = '1111111';
    expect(computeStreak(daily, new Set(), TODAY)).toBe(0);
    expect(computeStreak(daily, new Set(['2026-12-27', '2026-12-28']), TODAY)).toBe(2);
    expect(computeStreak(daily, new Set(['2026-12-27', '2026-12-28', TODAY]), TODAY)).toBe(3);
    expect(computeStreak(daily, new Set(['2026-12-26', '2026-12-28']), TODAY)).toBe(1);
    // Lundi, mercredi, vendredi : les autres jours ne cassent pas la série.
    expect(computeStreak('1010100', new Set(['2026-12-28', '2026-12-25', '2026-12-23']), TODAY)).toBe(3);
  });

  test('coche, décoche et supprime avec l’historique', async () => {
    const input = { name: 'Lire', icon: 'book', color: '#9887EF', weekdays: '1111111', reminder_time: null };
    await saveHabit(db, null, input, TODAY, NOW);
    await setHabitDone(db, 1, TODAY, true);
    await setHabitDone(db, 1, TODAY, true);
    expect((await listHabits(db, TODAY))[0]).toMatchObject({ doneToday: true, streak: 1 });
    await setHabitDone(db, 1, TODAY, false);
    expect((await listHabits(db, TODAY))[0]).toMatchObject({ doneToday: false, streak: 0 });
    await setHabitDone(db, 1, TODAY, true);
    await deleteHabit(db, 1);
    expect(await db.getAllAsync('SELECT * FROM habit_logs')).toHaveLength(0);
  });
});

test('projets : progression, et tâches conservées après suppression', async () => {
  await saveProject(db, null, { name: 'Site', description: '', color: '#338CED', due_date: null }, NOW);
  await saveTask(db, null, task({ project_id: 1 }), NOW);
  await saveTask(db, null, task({ project_id: 1 }), NOW);
  await setTaskDone(db, 1, true, NOW);
  expect(await getProject(db, 1)).toMatchObject({ total_tasks: 2, done_tasks: 1 });
  await deleteProject(db, 1);
  expect(await listProjects(db)).toHaveLength(0);
  expect((await getTask(db, 2))?.project_id).toBeNull();
});

test('statistiques calculées à partir des vraies données', async () => {
  await saveTask(db, null, task({}), NOW);
  await setTaskDone(db, 1, true, NOW);
  const habit = { name: 'Lire', icon: 'book', color: '#9887EF', weekdays: '1111111', reminder_time: null };
  await saveHabit(db, null, habit, '2026-12-28', NOW);
  await setHabitDone(db, 1, TODAY, true);
  const timer = startTimer('focus', 25 * 60_000, 1, NOW);
  await storeTimer(db, timer);
  await finishTimer(db, timer, NOW + 25 * 60_000);

  const stats = await getStats(db, TODAY, 7);
  expect(stats).toHaveLength(7);
  expect(stats[6]).toEqual({ day: TODAY, tasksDone: 1, focusSeconds: 1500, habitsDone: 1, habitsPlanned: 1 });
  expect(stats[5]).toMatchObject({ habitsDone: 0, habitsPlanned: 1 });
  // Avant la création de l'habitude, rien n'était prévu.
  expect(stats[4]).toMatchObject({ habitsPlanned: 0 });
});

test('rappels : seulement ceux qui sont utiles', async () => {
  await saveTask(db, null, task({ due_date: TODAY, due_time: '10:00', reminder_minutes: 15 }), NOW);
  await saveTask(db, null, task({ due_date: TODAY, due_time: '08:00', reminder_minutes: 0 }), NOW); // passé
  await saveTask(db, null, task({ due_date: TODAY, due_time: '11:00', reminder_minutes: 0 }), NOW);
  await setTaskDone(db, 3, true, NOW); // terminé
  await saveEvent(db, null, event({ start_time: '14:00', reminder_minutes: 60 }), NOW);
  await saveHabit(
    db, null,
    { name: 'Sport', icon: 'barbell', color: '#9887EF', weekdays: '1000001', reminder_time: '18:30' },
    TODAY, NOW,
  );
  await storeTimer(db, startTimer('focus', 25 * 60_000, null, NOW));

  const plan = await planReminders(db, NOW);
  expect(plan.map((reminder) => reminder.id)).toEqual([
    'myday-focus-end', 'myday-task-1', 'myday-event-1', 'myday-habit-1-0', 'myday-habit-1-6',
  ]);
  expect(plan[1]!.trigger).toEqual({ kind: 'date', at: new Date(2026, 11, 29, 9, 45).getTime() });
  // Lundi = 2 et dimanche = 1 pour Expo.
  expect(plan[3]!.trigger).toEqual({ kind: 'weekly', weekday: 2, hour: 18, minute: 30 });
  expect(plan[4]!.trigger).toMatchObject({ weekday: 1 });
});
