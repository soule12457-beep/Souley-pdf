import {
  addDays, addMonths, formatClock, formatDayLong, formatDayShort, formatDuration, formatMonth,
  lastDays, monthGrid, weekdayIndex,
} from '@/utils/dates';

test('navigue entre les jours, les mois et les années', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  expect(addMonths('2026-12', 1)).toBe('2027-01');
  expect(lastDays('2026-03-01', 3)).toEqual(['2026-02-27', '2026-02-28', '2026-03-01']);
});

test('reste juste au changement d’heure', () => {
  // Passages à l'heure d'été et d'hiver en France en 2026.
  expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
  expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
});

test('commence la semaine le lundi', () => {
  expect(weekdayIndex('2026-12-28')).toBe(0);
  expect(weekdayIndex('2027-01-03')).toBe(6);
});

test('construit la grille complète du mois', () => {
  const grid = monthGrid('2026-12');
  expect(grid[0]![0]).toBe('2026-11-30');
  expect(grid.at(-1)![6]).toBe('2027-01-03');
  expect(grid).toHaveLength(5);
  // Février 2027 tient exactement sur quatre semaines.
  expect(monthGrid('2027-02')).toHaveLength(4);
});

test('affiche les dates et durées en français', () => {
  expect(formatDayLong('2026-01-01')).toBe('jeudi 1er janvier');
  expect(formatMonth('2026-08')).toBe('Août 2026');
  expect(formatDayShort('2026-12-30', '2026-12-29')).toBe('Demain');
  expect(formatDayShort('2027-01-05', '2026-12-29')).toBe('5 janvier 2027');
  expect(formatDuration(3900)).toBe('1 h 05');
  expect(formatDuration(1500)).toBe('25 min');
  expect(formatClock(65)).toBe('01:05');
  expect(formatClock(3661)).toBe('1:01:01');
});
