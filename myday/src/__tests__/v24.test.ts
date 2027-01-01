import { setSetting } from '@/database/settings';
import { createTestDb } from '@/database/testDb';
import type { Db } from '@/database/types';
import { saveEvent, type EventInput } from '@/features/agenda/repository';
import { getFocusMinutes } from '@/features/focus/repository';
import { listHabitDays, saveHabit, setHabitDone } from '@/features/habits/repository';
import { loadSearchIndex, searchIn } from '@/features/search/repository';
import { DEFAULT_PREFERENCES, getPreferences, savePreferences } from '@/features/settings/preferences';
import { applyCriteria, NO_CRITERIA } from '@/features/tasks/filters';
import { getTask, listTasks, listTasksBetween, saveTask, type TaskInput } from '@/features/tasks/repository';
import {
  expiredCopies, folderName, getBackupFolder, keepSafetyCopy, listCopies, runAutoBackup, setBackupFolder,
} from '@/services/autoBackup';
import { createBackup, describeBackup, parseBackup, restoreBackup } from '@/services/backup';
import { applyReminderAction } from '@/services/reminderActions';
import { planReminders } from '@/services/reminderPlan';
import { getSnoozed, snoozeReminder } from '@/services/snooze';
import { addDays, fromDayKey } from '@/utils/dates';

// Faux espace de fichiers : les copies privées et le dossier choisi par l'utilisateur.
const mockLocal = new Map<string, string>();
const mockFolder = new Map<string, string>();
const mockDisk = { broken: false };
jest.mock('@/services/backupStore', () => ({
  listLocalCopies: () => [...mockLocal.keys()],
  readLocalCopy: async (name: string) => mockLocal.get(name),
  writeLocalCopy: async (name: string, content: string) => mockLocal.set(name, content),
  deleteLocalCopy: (name: string) => mockLocal.delete(name),
  pickFolder: async () => null,
  writeToFolder: async (_uri: string, name: string, content: string, expired: (names: string[]) => string[]) => {
    if (mockDisk.broken) throw new Error('dossier supprimé');
    mockFolder.set(name, content);
    expired([...mockFolder.keys()]).forEach((old) => mockFolder.delete(old));
  },
}));

const TODAY = '2027-01-01'; // un vendredi
const MIN = 60_000;
const NOW = fromDayKey(TODAY, '06:00').getTime();
const task = (input: Partial<TaskInput>): TaskInput => ({
  title: 'Tâche', notes: '', priority: 0, due_date: TODAY, due_time: null, reminder_minutes: null,
  project_id: null, repeat: null, ...input,
});
const event = (input: Partial<EventInput>): EventInput => ({
  title: 'Événement', notes: '', location: '', color: '#9887EF', day: TODAY, start_time: '10:00', end_time: null,
  reminder_minutes: 0, repeat: null, repeat_until: null, ...input,
});
const habit = { name: 'Lire', icon: 'book', color: '#9887EF', weekdays: '1111111', reminder_time: '20:00' };

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  mockLocal.clear();
  mockFolder.clear();
  mockDisk.broken = false;
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('préférences', () => {
  test('gardées, et valeurs par défaut pour ce qui est absent ou abîmé', async () => {
    expect(await getPreferences(db)).toEqual(DEFAULT_PREFERENCES);
    await savePreferences(db, { startTab: 'tasks', morning: '07:15' });
    await savePreferences(db, { haptics: 'light' });
    expect(await getPreferences(db)).toEqual({
      ...DEFAULT_PREFERENCES, startTab: 'tasks', morning: '07:15', haptics: 'light',
    });
    // Réglage d'avant la 2.6 : un simple oui ou non.
    await setSetting(db, 'preferences', '{"haptics":false,"dayStart":"22:00","dayEnd":"08:00"}');
    expect(await getPreferences(db)).toEqual({ ...DEFAULT_PREFERENCES, haptics: 'off' });
    for (const broken of ['abîmé', 'null', '3', '[]', '{"startTab":"x","eventMinutes":-4,"morning":"25:99","tasks":{"sort":1}}']) {
      await setSetting(db, 'preferences', broken);
      expect(await getPreferences(db)).toEqual(DEFAULT_PREFERENCES);
    }
  });

  test('la durée Focus choisie sert aussi depuis une tâche', async () => {
    expect(await getFocusMinutes(db)).toBe(25);
    await setSetting(db, 'focus_minutes', '45');
    expect(await getFocusMinutes(db)).toBe(45);
  });
});

describe('rappels', () => {
  const ids = async (now = NOW) => (await planReminders(db, now)).map((reminder) => reminder.id);

  test('chaque type se coupe séparément', async () => {
    await saveTask(db, null, task({ due_time: '09:00', reminder_minutes: 0 }), NOW);
    await saveEvent(db, null, event({}), NOW);
    await saveHabit(db, null, { ...habit, weekdays: '1000000' }, TODAY, NOW);
    expect(await ids()).toEqual(['myday-task-1', 'myday-event-1', 'myday-habit-1-0']);
    await savePreferences(db, { notifyTasks: false });
    expect(await ids()).toEqual(['myday-event-1', 'myday-habit-1-0']);
    await savePreferences(db, { notifyEvents: false, notifyHabits: false });
    expect(await ids()).toEqual([]);
  });

  test('un rappel reporté revient, sauf si la tâche est terminée', async () => {
    await saveTask(db, null, task({ due_time: '09:00', reminder_minutes: 0 }), NOW);
    const at = fromDayKey(TODAY, '09:00').getTime();
    const target = (await planReminders(db, NOW))[0]!.target!;
    expect(await applyReminderAction(db, 'snooze', target, at, at + MIN)).toBe('Rappel reporté de 10 min');
    expect(await planReminders(db, at + MIN)).toMatchObject([
      { id: 'myday-snooze-task-1', trigger: { kind: 'date', at: at + 11 * MIN } },
    ]);
    await applyReminderAction(db, 'done', target, at, at + 2 * MIN);
    expect(await planReminders(db, at + 2 * MIN)).toEqual([]);
    // Un report passé est oublié au report suivant.
    await snoozeReminder(db, 'event-9', at + 60 * MIN);
    expect(Object.keys(await getSnoozed(db))).toEqual(['event-9']);
  });

  test('« Terminer » deux fois ne crée pas deux répétitions', async () => {
    const id = await saveTask(db, null, task({ title: 'Sport', repeat: 'daily' }), NOW);
    const target = { kind: 'task' as const, id, key: `task-${id}` };
    await applyReminderAction(db, 'done', target, NOW, NOW);
    expect(await applyReminderAction(db, 'done', target, NOW, NOW)).toBe('« Sport » terminée');
    expect(await listTasks(db, 'upcoming', TODAY)).toHaveLength(1);
    expect(await applyReminderAction(db, 'done', { ...target, id: 99 }, NOW, NOW)).toBe("Cette tâche n'existe plus");
  });

  test('une habitude compte pour le jour du rappel, même touchée après minuit', async () => {
    await saveHabit(db, null, habit, TODAY, NOW);
    const shownAt = fromDayKey(TODAY, '20:00').getTime();
    await applyReminderAction(db, 'done', { kind: 'habit', id: 1, key: 'habit-1' }, shownAt, shownAt + 300 * MIN);
    expect(await listHabitDays(db, 1)).toEqual([TODAY]);
  });

  test('programme du matin et bilan du soir : nombres réels, jours vides silencieux', async () => {
    expect(await ids()).toEqual([]);
    await savePreferences(db, { morning: '07:30', evening: '20:00' });
    expect(await ids()).toEqual([]);

    await saveTask(db, null, task({ title: 'Ancienne', due_date: addDays(TODAY, -2) }), NOW);
    await saveTask(db, null, task({}), NOW);
    await saveEvent(db, null, event({ reminder_minutes: null }), NOW);
    await saveHabit(db, null, { ...habit, reminder_time: null, weekdays: '0000100' }, TODAY, NOW);
    const plan = await planReminders(db, NOW);
    const body = (id: string) => plan.find((reminder) => reminder.id === id)?.body;
    expect(body(`myday-matin-${TODAY}`)).toBe('2 tâches (dont 1 en retard), 1 événement et 1 habitude.');
    expect(body(`myday-soir-${TODAY}`)).toBe('2 tâches (dont 1 en retard) et 1 habitude.');
    expect(body(`myday-matin-${addDays(TODAY, 1)}`)).toBe('2 tâches (dont 2 en retard).');
    expect(plan).toHaveLength(14);

    await applyReminderAction(db, 'done', { kind: 'task', id: 1, key: 'task-1' }, NOW, NOW);
    await applyReminderAction(db, 'done', { kind: 'task', id: 2, key: 'task-2' }, NOW, NOW);
    await setHabitDone(db, 1, TODAY, true);
    expect((await planReminders(db, NOW)).map(({ id, body: text }) => [id, text])).toEqual([
      [`myday-matin-${TODAY}`, '1 événement.'],
    ]);
  });
});

describe('sauvegardes', () => {
  const day = (index: number) => new Date(fromDayKey(addDays(TODAY, index), '08:00'));

  test('une copie par jour, sept gardées, jamais une application vide', async () => {
    await runAutoBackup(db, day(0));
    expect(listCopies()).toEqual([]);
    await saveTask(db, null, task({}), NOW);
    for (let index = 0; index < 9; index += 1) await runAutoBackup(db, day(index));
    await runAutoBackup(db, day(8));
    expect(listCopies().map((copy) => copy.day)).toEqual([8, 7, 6, 5, 4, 3, 2].map((index) => addDays(TODAY, index)));
  });

  test('le dossier choisi ne perd jamais les fichiers d’une autre installation', async () => {
    const old = Array.from({ length: 9 }, (_, index) => `MyDay-2026-12-0${index + 1}-aaaaa.json`);
    for (const name of [...old, 'photo.json']) mockFolder.set(name, 'ancien');
    await saveTask(db, null, task({}), NOW);
    await setBackupFolder(db, { uri: 'content://x', tag: 'bbbbb', lastAt: null, failed: false });
    for (let index = 0; index < 9; index += 1) await runAutoBackup(db, day(index));
    expect([...mockFolder.keys()].filter((name) => name.includes('bbbbb'))).toHaveLength(7);
    for (const name of [...old, 'photo.json']) expect(mockFolder.get(name)).toBe('ancien');
    expect(expiredCopies(old, 'aaaaa')).toEqual([old[1], old[0]]);

    mockDisk.broken = true;
    await runAutoBackup(db, day(9));
    expect(await getBackupFolder(db)).toMatchObject({ failed: true, lastAt: day(8).getTime() });
    expect(listCopies()[0]!.day).toBe(addDays(TODAY, 9));
  });

  test('restaurer se défait, et garde le dossier de ce téléphone', async () => {
    await saveTask(db, null, task({ title: 'Avant' }), NOW);
    const earlier = parseBackup(await createBackup(db, day(0)));
    expect(describeBackup(earlier)).toBe('1 tâche');
    await saveTask(db, null, task({ title: 'Après' }), NOW);
    const folder = { uri: 'content://x', tag: 'bbbbb', lastAt: null, failed: false };
    await setBackupFolder(db, folder);

    await keepSafetyCopy(db, day(1));
    await restoreBackup(db, earlier);
    expect(await getTask(db, 2)).toBeNull();
    expect(await getBackupFolder(db)).toEqual(folder);

    expect(listCopies()[0]).toEqual({ name: 'avant-restauration.json', day: null });
    await restoreBackup(db, parseBackup(mockLocal.get('avant-restauration.json')!));
    expect(await getTask(db, 2)).toMatchObject({ title: 'Après' });
    expect(await getBackupFolder(db)).toEqual(folder);
  });

  test('nom lisible du dossier', () => {
    const base = 'content://com.android.externalstorage.documents/tree/';
    expect(folderName(`${base}primary%3ADocuments%2FMyDay/`)).toBe('Documents/MyDay');
    expect(folderName(`${base}primary%3A`)).toBe('Mémoire du téléphone');
  });
});

test('recherche : un index, plusieurs mots, sans accents', async () => {
  await saveTask(db, null, task({ title: 'Été à préparer', notes: 'billets' }), NOW);
  await saveEvent(db, null, event({ title: 'Fête', location: 'Salle d’été' }), NOW);
  const index = await loadSearchIndex(db);
  expect(searchIn(index, 'ETE').map((item) => item.kind).sort()).toEqual(['event', 'task']);
  expect(searchIn(index, 'billets ete')).toHaveLength(1);
  expect(searchIn(index, '  ')).toEqual([]);
});

test('tri par priorité, l’ordre des dates gardé à priorité égale ; tâches de la semaine', async () => {
  const add = (title: string, priority: 0 | 1 | 2, offset: number) =>
    saveTask(db, null, task({ title, priority, due_date: addDays(TODAY, offset) }), NOW);
  await add('a', 0, 1);
  await add('b', 2, 3);
  await add('c', 2, 2);
  await add('d', 1, 9);
  const titles = applyCriteria(await listTasks(db, 'upcoming', TODAY), { ...NO_CRITERIA, sort: 'priority' });
  expect(titles.map((item) => item.title)).toEqual(['c', 'b', 'd', 'a']);
  expect((await listTasksBetween(db, TODAY, addDays(TODAY, 6))).map((item) => item.title)).toEqual(['a', 'c', 'b']);
});
