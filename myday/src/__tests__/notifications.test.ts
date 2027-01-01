import * as Notifications from 'expo-notifications';

import { createTestDb } from '@/database/testDb';
import { saveTask, setTaskDone, type TaskInput } from '@/features/tasks/repository';
import { syncReminders } from '@/services/notifications';
import { addDays, toDayKey } from '@/utils/dates';

// Faux planificateur Android : il garde en mémoire ce que l'application programme.
const mockScheduled = new Map<string, Notifications.NotificationRequestInput>();

jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date', WEEKLY: 'weekly' },
  getAllScheduledNotificationsAsync: jest.fn(async () => [...mockScheduled.values()]),
  scheduleNotificationAsync: jest.fn(async (request) => mockScheduled.set(request.identifier, request)),
  cancelScheduledNotificationAsync: jest.fn(async (id) => mockScheduled.delete(id)),
}));

const tomorrow = addDays(toDayKey(new Date()), 1);
const task: TaskInput = {
  title: 'Dentiste', notes: '', priority: 0, due_date: tomorrow, due_time: '10:00',
  reminder_minutes: 30, project_id: null, repeat: null,
};

test('les notifications suivent les modifications des tâches', async () => {
  const db = await createTestDb();
  const schedule = jest.mocked(Notifications.scheduleNotificationAsync);

  await saveTask(db, null, task, Date.now());
  await syncReminders(db);
  expect([...mockScheduled.keys()]).toEqual(['myday-task-1']);
  expect(mockScheduled.get('myday-task-1')?.content.title).toBe('Dentiste');

  // Rien n'a changé : rien n'est reprogrammé.
  await syncReminders(db);
  expect(schedule).toHaveBeenCalledTimes(1);

  await saveTask(db, 1, { ...task, due_time: '11:00' }, Date.now());
  await syncReminders(db);
  expect(schedule).toHaveBeenCalledTimes(2);
  expect(mockScheduled.get('myday-task-1')?.content.body).toBe('Tâche prévue à 11:00');

  await setTaskDone(db, 1, true, Date.now());
  await syncReminders(db);
  expect(mockScheduled.size).toBe(0);
});

test('au démarrage, tout est reprogrammé même si la liste semble à jour (après « Forcer l’arrêt »)', async () => {
  const db = await createTestDb();
  const schedule = jest.mocked(Notifications.scheduleNotificationAsync);
  await saveTask(db, null, task, Date.now());
  await syncReminders(db);
  const before = [...mockScheduled.entries()];
  schedule.mockClear();

  // Nouveau lancement : la mémoire de l'application repart de zéro, la liste d'Expo est restée.
  let restarted = syncReminders;
  jest.isolateModules(() => {
    jest.doMock('expo-notifications', () => Notifications);
    restarted = jest.requireActual<typeof import('@/services/notifications')>('@/services/notifications').syncReminders;
  });
  await restarted(db);
  expect(schedule).toHaveBeenCalledTimes(1);
  expect([...mockScheduled.entries()]).toEqual(before);

  // Ensuite, seulement ce qui change.
  await restarted(db);
  expect(schedule).toHaveBeenCalledTimes(1);
});
