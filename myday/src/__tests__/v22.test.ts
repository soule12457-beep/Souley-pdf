import { migrate } from '@/database/migrations';
import { setSetting } from '@/database/settings';
import { createTestDb } from '@/database/testDb';
import type { Db } from '@/database/types';
import {
  beginTimer, finishTimer, getFirstFocusDay, getFocusDays, storeTimer, totalFocus,
} from '@/features/focus/repository';
import { AMBIENCES, DEFAULT_SOUND, getSoundSettings, saveSoundSettings } from '@/features/focus/sound';
import { pauseTimer, startTimer } from '@/features/focus/timer';
import { search } from '@/features/search/repository';
import {
  deleteTask, getDayProgress, getTask, listSubtasks, listTodayTasks, saveTaskWithSubtasks, setSubtaskDone, setTaskDone,
  taskProgress, withDraft, type TaskInput,
} from '@/features/tasks/repository';
import { createBackup, parseBackup, restoreBackup } from '@/services/backup';
import { isDue, planReminders } from '@/services/reminderPlan';

const TODAY = '2026-12-30'; // un mercredi
const NOW = new Date(2026, 11, 30, 9, 0).getTime();
const MIN = 60_000;
const maths: TaskInput = {
  title: 'Réviser les mathématiques',
  notes: 'Préparer mon prochain devoir.',
  priority: 0,
  due_date: TODAY,
  due_time: null,
  reminder_minutes: null,
  project_id: null,
  repeat: null,
};
const STEPS = ['Relire le cours', 'Comprendre les formules', 'Faire les exercices', 'Corriger les erreurs'];

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

describe('sous-tâches', () => {
  beforeEach(async () => {
    await saveTaskWithSubtasks(db, null, maths, STEPS.map((title) => ({ title, done: false })), NOW);
  });

  test('description et sous-tâches sont enregistrées dans l’ordre', async () => {
    expect(await getTask(db, 1)).toMatchObject({ notes: maths.notes, subtasks_total: 4, subtasks_done: 0 });
    expect((await listSubtasks(db, 1)).map((item) => item.title)).toEqual(STEPS);
  });

  test('cocher toutes les sous-tâches ne termine pas la tâche', async () => {
    for (const { id } of await listSubtasks(db, 1)) await setSubtaskDone(db, id, true);
    expect(await getTask(db, 1)).toMatchObject({ subtasks_done: 4, completed_at: null });
    const day = await getDayProgress(db, TODAY);
    expect(day).toMatchObject({ done: 0, total: 1 });
    expect(day.progress).toBeCloseTo(0.8);
    await setTaskDone(db, 1, true, NOW);
    expect(await getDayProgress(db, TODAY)).toEqual({ done: 1, total: 1, progress: 1 });
  });

  test('terminer la tâche laisse ses sous-tâches telles quelles', async () => {
    await setSubtaskDone(db, 2, true);
    await setTaskDone(db, 1, true, NOW);
    await setTaskDone(db, 1, false, NOW);
    expect((await listSubtasks(db, 1)).map((item) => item.done)).toEqual([false, true, false, false]);
  });

  test('modifier, retirer, ajouter et déplacer gardent l’état et l’identité des autres', async () => {
    await setSubtaskDone(db, 3, true);
    const [a, , c, d] = await listSubtasks(db, 1);
    const next = withDraft([d!, { ...a!, title: 'Relire le chapitre' }, c!, { title: '  ', done: false }], ' Dormir ');
    await saveTaskWithSubtasks(db, 1, maths, next, NOW);
    expect(await listSubtasks(db, 1)).toEqual([
      { id: 4, title: 'Corriger les erreurs', done: false },
      { id: 1, title: 'Relire le chapitre', done: false },
      { id: 3, title: 'Faire les exercices', done: true },
      { id: 5, title: 'Dormir', done: false },
    ]);
  });

  test('les sous-tâches d’une autre tâche ne sont jamais touchées', async () => {
    await saveTaskWithSubtasks(db, null, { ...maths, title: 'Autre' }, [{ title: 'Seule', done: true }], NOW);
    await saveTaskWithSubtasks(db, 1, maths, [], NOW);
    expect(await listSubtasks(db, 1)).toEqual([]);
    expect(await listSubtasks(db, 2)).toMatchObject([{ title: 'Seule', done: true }]);
  });

  test('supprimer la tâche supprime ses sous-tâches', async () => {
    await deleteTask(db, 1);
    expect(await db.getAllAsync('SELECT * FROM subtasks')).toEqual([]);
  });

  test('l’avancement affiché et celui calculé par SQLite suivent la même règle', async () => {
    await saveTaskWithSubtasks(db, null, { ...maths, title: 'Simple' }, [], NOW);
    await setSubtaskDone(db, 1, true);
    const tasks = await listTodayTasks(db, TODAY);
    const { progress } = await getDayProgress(db, TODAY);
    expect(progress).toBeCloseTo(tasks.reduce((sum, task) => sum + taskProgress(task), 0));
    expect(progress).toBeCloseTo(0.2);
  });

  test('la recherche trouve une sous-tâche', async () => {
    expect(await search(db, 'formules')).toMatchObject([{ kind: 'task', title: maths.title }]);
  });

  test('sauvegarde et restauration gardent description, sous-tâches et réglages du son', async () => {
    await setSubtaskDone(db, 2, true);
    await saveSoundSettings(db, { ambience: 'rain', volume: 30 });
    const file = await createBackup(db, new Date(NOW));
    const other = await createTestDb();
    await restoreBackup(other, parseBackup(file));
    expect(await listSubtasks(other, 1)).toEqual(await listSubtasks(db, 1));
    expect((await getTask(other, 1))?.notes).toBe(maths.notes);
    expect(await getSoundSettings(other)).toMatchObject({ ambience: 'rain', volume: 30 });
  });
});

test('la mise à jour depuis la version 1 garde les descriptions et accepte des sous-tâches', async () => {
  const old = await createTestDb(1);
  await old.execAsync(`
    INSERT INTO tasks (id, title, notes, priority, created_at) VALUES (1, 'Ancienne', 'Mes notes', 0, 1);`);
  await migrate(old);
  const kept = (await getTask(old, 1))!;
  expect(kept).toMatchObject({ title: 'Ancienne', notes: 'Mes notes', subtasks_total: 0 });
  await saveTaskWithSubtasks(old, 1, kept, [{ title: 'Faite', done: true }, { title: 'À faire', done: false }], NOW);
  await migrate(old); // Rouvrir l'application ne change rien.
  expect(await listSubtasks(old, 1)).toMatchObject([{ title: 'Faite', done: true }, { title: 'À faire', done: false }]);
});

describe('son du mode Focus', () => {
  test('réglages par défaut, enregistrement partiel, valeurs illisibles', async () => {
    expect(await getSoundSettings(db)).toEqual(DEFAULT_SOUND);
    for (const { id } of AMBIENCES) {
      await saveSoundSettings(db, { ambience: id });
      expect(await getSoundSettings(db)).toEqual({ ...DEFAULT_SOUND, ambience: id });
    }
    await setSetting(db, 'focus_sound', '{"ambience":"inconnue","volume":900}');
    expect(await getSoundSettings(db)).toEqual({ ...DEFAULT_SOUND, volume: 100 });
    await setSetting(db, 'focus_sound', 'abîmé');
    expect(await getSoundSettings(db)).toEqual(DEFAULT_SOUND);
  });

  test('la notification de fin suit le choix du son, et disparaît en pause', async () => {
    const timer = startTimer('focus', 25 * MIN, null, NOW);
    await beginTimer(db, timer);
    const end = async () => (await planReminders(db, NOW)).find((item) => item.id === 'myday-focus-end');
    expect(await end()).toMatchObject({ channel: 'focus', trigger: { at: NOW + 25 * MIN } });
    await saveSoundSettings(db, { chimes: false });
    expect(await end()).toMatchObject({ channel: 'focus-discret' });
    await saveSoundSettings(db, { chimes: true, enabled: false });
    expect(await end()).toMatchObject({ channel: 'focus-discret' });
    await storeTimer(db, pauseTimer(timer, NOW + MIN));
    expect(await end()).toBeUndefined();
  });
});

test('un rappel dont l’heure vient de passer n’est plus annulé', async () => {
  await beginTimer(db, startTimer('focus', 25 * MIN, null, NOW));
  const signature = JSON.stringify((await planReminders(db, NOW))[0]);
  expect(isDue(signature, NOW + 25 * MIN - 1)).toBe(false); // Session arrêtée avant la fin : annulé.
  expect(isDue(signature, NOW + 25 * MIN)).toBe(true);
  expect(isDue(undefined, NOW)).toBe(false);
});

test('statistiques Focus par jour et par semaine', async () => {
  expect(await getFirstFocusDay(db)).toBeNull();
  const session = async (day: number, minutes: number) => {
    const start = new Date(2026, 11, day, 10, 0).getTime();
    const timer = startTimer('focus', minutes * MIN, null, start);
    await beginTimer(db, timer);
    await finishTimer(db, timer, start + minutes * MIN);
  };
  await session(27, 90); // dimanche de la semaine d'avant
  await session(28, 25);
  await session(30, 15);
  await session(30, 45);
  const week = await getFocusDays(db, '2026-12-28', '2027-01-03');
  expect(week.map((day) => day.seconds / 60)).toEqual([25, 0, 60, 0, 0, 0, 0]);
  expect(week[2]).toMatchObject({ day: TODAY, sessions: 2 });
  expect(totalFocus(week)).toEqual({ seconds: 85 * 60, sessions: 3, activeDays: 2 });
  expect(await getFirstFocusDay(db)).toBe('2026-12-27');
});
