import { createTestDb } from '@/database/testDb';
import { finishTimer, getFocusSeconds, getStoredTimer, listRecentSessions, storeTimer } from '@/features/focus/repository';
import { elapsedMs, endsAt, isFinished, pauseTimer, resumeTimer, startTimer } from '@/features/focus/timer';
import { toDayKey } from '@/utils/dates';

const MIN = 60_000;
const T0 = new Date(2026, 11, 29, 10, 0).getTime();
const DAY = toDayKey(new Date(T0));

test('le temps de pause ne compte pas', () => {
  let timer = startTimer('focus', 25 * MIN, null, T0);
  timer = pauseTimer(timer, T0 + 10 * MIN);
  expect(elapsedMs(timer, T0 + 60 * MIN)).toBe(10 * MIN);
  expect(endsAt(timer)).toBeNull();
  timer = resumeTimer(timer, T0 + 60 * MIN);
  expect(endsAt(timer)).toBe(T0 + 75 * MIN);
  expect(isFinished(timer, T0 + 74 * MIN)).toBe(false);
  expect(isFinished(timer, T0 + 75 * MIN)).toBe(true);
});

test('le mode libre ne se termine jamais seul', () => {
  const timer = startTimer('focus', null, null, T0);
  expect(isFinished(timer, T0 + 500 * MIN)).toBe(false);
  expect(elapsedMs(timer, T0 + 90 * MIN)).toBe(90 * MIN);
});

test('une session finie pendant que l’application était fermée est enregistrée à sa durée prévue', async () => {
  const db = await createTestDb();
  await storeTimer(db, startTimer('focus', 25 * MIN, null, T0));
  const restored = (await getStoredTimer(db))!;
  expect(await finishTimer(db, restored, T0 + 300 * MIN)).toBe(1500);
  expect(await getFocusSeconds(db, DAY)).toBe(1500);
  expect(await getStoredTimer(db)).toBeNull();
});

test('une session n’est jamais comptée deux fois', async () => {
  const db = await createTestDb();
  const timer = startTimer('focus', 25 * MIN, null, T0);
  await storeTimer(db, timer);
  await finishTimer(db, timer, T0 + 25 * MIN);
  await finishTimer(db, timer, T0 + 25 * MIN);
  expect(await listRecentSessions(db, 10)).toHaveLength(1);
});

test('les pauses et les sessions de moins d’une minute ne sont pas enregistrées', async () => {
  const db = await createTestDb();
  for (const timer of [startTimer('break', 5 * MIN, null, T0), startTimer('focus', 25 * MIN, null, T0)]) {
    await storeTimer(db, timer);
    await finishTimer(db, timer, timer.phase === 'break' ? T0 + 5 * MIN : T0 + 30_000);
    expect(await getStoredTimer(db)).toBeNull();
  }
  expect(await listRecentSessions(db, 10)).toHaveLength(0);
});
