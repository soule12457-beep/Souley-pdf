import { createTestDb } from '@/database/testDb';
import type { Db } from '@/database/types';
import { beginTimer, finishTimer, getStoredTimer, listRecentSessions } from '@/features/focus/repository';
import { endsAt, isFinished, startTimer } from '@/features/focus/timer';
import { applyLiveChange, getChipStatus, hasLiveChange, showLiveTimer } from '@/services/liveTimer';
import { planReminders } from '@/services/reminderPlan';
import { weekDays } from '@/utils/dates';

const mockNative = {
  change: null as string | null,
  show: jest.fn(),
  clear: jest.fn(),
  getChange: () => mockNative.change,
  confirmChange: jest.fn((change: string) => {
    if (mockNative.change === change) mockNative.change = null;
  }),
  getChipStatus: () => 'unsupported',
};

jest.mock('expo', () => ({
  // Lu seulement à l'appel : `mockNative` n'existe pas encore quand le service est chargé.
  requireOptionalNativeModule: () =>
    new Proxy({}, { get: (_target, key) => mockNative[key as keyof typeof mockNative] }),
}));

const NOW = new Date(2026, 11, 30, 21, 40).getTime();
const MIN = 60_000;
const timer = startTimer('focus', 30 * MIN, null, NOW);
let db: Db;

/** Pause ou reprise faite depuis la notification Android. */
const fromNotification = (change: object) => {
  mockNative.change = JSON.stringify({ ...timer, isBreak: false, chime: true, ...change });
};

beforeEach(async () => {
  db = await createTestDb();
  mockNative.change = null;
  jest.clearAllMocks();
});

test('Android reçoit le minuteur, puis son retrait', () => {
  showLiveTimer(startTimer('break', 5 * MIN, null, NOW), false);
  expect(JSON.parse(mockNative.show.mock.calls[0][0] as string)).toEqual({
    startedAt: NOW, isBreak: true, plannedMs: 5 * MIN, runningSince: NOW, accumulatedMs: 0, chime: false,
  });
  showLiveTimer(null, true);
  expect(mockNative.clear).toHaveBeenCalledTimes(1);
  expect(getChipStatus()).toBeNull();
});

test('une pause faite depuis la notification est enregistrée une seule fois', async () => {
  await beginTimer(db, timer);
  fromNotification({ runningSince: null, accumulatedMs: 10 * MIN });
  expect(hasLiveChange()).toBe(true);
  await applyLiveChange(db);
  expect(await getStoredTimer(db)).toEqual({ ...timer, runningSince: null, accumulatedMs: 10 * MIN });
  expect(hasLiveChange()).toBe(false);
  await applyLiveChange(db);
  expect(mockNative.confirmChange).toHaveBeenCalledTimes(1);
});

test('pause, reprise et fin, application fermée : la session a la bonne durée et la bonne fin', async () => {
  await beginTimer(db, timer);
  // 10 min de concentration, 15 min de pause, puis les 20 min restantes.
  fromNotification({ runningSince: NOW + 25 * MIN, accumulatedMs: 10 * MIN });
  await applyLiveChange(db);
  const stored = (await getStoredTimer(db))!;
  expect(endsAt(stored)).toBe(NOW + 45 * MIN);
  expect(isFinished(stored, NOW + 40 * MIN)).toBe(false);
  await finishTimer(db, stored, NOW + 3 * 60 * MIN);
  expect(await listRecentSessions(db, 5)).toMatchObject([{ duration_seconds: 30 * 60 }]);
  expect(await db.getFirstAsync('SELECT ended_at FROM focus_sessions')).toEqual({ ended_at: NOW + 45 * MIN });
});

test('la commande d’une ancienne session ne touche pas la nouvelle', async () => {
  const next = startTimer('break', 5 * MIN, null, NOW + 60 * MIN);
  await beginTimer(db, next);
  fromNotification({ runningSince: null, accumulatedMs: MIN });
  await applyLiveChange(db);
  expect(await getStoredTimer(db)).toEqual(next);
  expect(hasLiveChange()).toBe(false);
});

test('la fin du minuteur n’est plus programmée deux fois', async () => {
  await beginTimer(db, timer);
  expect(await planReminders(db, NOW)).toEqual([]);
});

test('la semaine va toujours du lundi au dimanche', () => {
  const week = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
  for (const day of week) expect(weekDays(day)).toEqual(week);
  expect(weekDays('2027-01-04')[0]).toBe('2027-01-04');
});
