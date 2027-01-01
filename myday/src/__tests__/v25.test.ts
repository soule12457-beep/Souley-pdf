import { createTestDb } from '@/database/testDb';
import type { Db } from '@/database/types';
import { shiftTime } from '@/features/agenda/layout';
import {
  canMoveSeries, getEvent, getShownDay, listEventsBetween, moveEvent, saveEvent, saveSeries, skipOccurrence, undoMove,
  type AgendaEvent, type EventInput,
} from '@/features/agenda/repository';
import { createBackup, parseBackup, restoreBackup } from '@/services/backup';
import { planReminders } from '@/services/reminderPlan';
import { fromDayKey } from '@/utils/dates';
import { moveRepeat, occurrencesBetween, repeatLabel } from '@/utils/recurrence';

const NOW = fromDayKey('2027-01-01', '06:00').getTime(); // un vendredi
const event = (input: Partial<EventInput>): EventInput => ({
  title: 'Cours', notes: '', location: '', color: '#338CED', day: '2027-01-04', start_time: '10:10', end_time: '11:40',
  reminder_minutes: 10, repeat: null, repeat_until: null, ...input,
});

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});
const days = async (to = '2027-02-28') => (await listEventsBetween(db, '2026-12-01', to)).map((row) => row.day.slice(5));
const at = async (day: string): Promise<AgendaEvent> => (await listEventsBetween(db, day, day))[0]!;

describe('certains jours de la semaine', () => {
  test('tombe les jours cochés, jusqu’à la date de fin incluse', async () => {
    // Commence un mardi : la première fois est le mercredi.
    await saveEvent(db, null, event({ day: '2027-01-05', repeat: 'days:1010000', repeat_until: '2027-01-18' }), NOW);
    expect(await days()).toEqual(['01-06', '01-11', '01-13', '01-18']);
    expect((await getEvent(db, 1))?.day).toBe('2027-01-06');
  });
  test('libellés', () => {
    expect(repeatLabel('days:1010100')).toBe('Lun., mer. et ven.');
    expect(repeatLabel('days:0100000')).toBe('Le mardi');
    expect(repeatLabel('monthly')).toBe('Tous les mois');
  });
  test('une donnée abîmée ne bloque pas l’agenda', () => {
    expect(occurrencesBetween('2027-01-01', 'days:0000000', '2027-01-01', '2027-12-31')).toEqual([]);
    expect(occurrencesBetween('2027-01-01', 'days:', '2027-01-01', '2027-12-31')).toEqual([]);
  });
  test('programme les rappels et survit à une sauvegarde', async () => {
    await saveEvent(db, null, event({ repeat: 'days:1000001', repeat_until: '2027-01-11' }), NOW);
    expect((await planReminders(db, NOW)).map((row) => row.id)).toEqual([
      'myday-event-1-2027-01-04', 'myday-event-1-2027-01-10', 'myday-event-1-2027-01-11',
    ]);
    const other = await createTestDb();
    await restoreBackup(other, parseBackup(await createBackup(db, new Date(NOW))));
    expect((await getEvent(other, 1))?.repeat).toBe('days:1000001');
  });
});

describe('modifier toute une série', () => {
  test('les jours supprimés ne réapparaissent pas quand la série change de jour', async () => {
    await saveEvent(db, null, event({ repeat: 'weekly' }), NOW);
    await skipOccurrence(db, 1, '2027-01-11');
    await saveSeries(db, 1, '2027-01-18', event({ day: '2027-01-19', repeat: 'weekly' }), NOW);
    expect(await days('2027-02-02')).toEqual(['01-05', '01-19', '01-26', '02-02']);
  });
  test('changer de rythme part du jour affiché, sans perdre le début', async () => {
    await saveEvent(db, null, event({ repeat: 'daily' }), NOW);
    await saveSeries(db, 1, '2027-01-20', event({ day: '2027-01-20', repeat: 'weekly' }), NOW);
    expect(await days('2027-01-27')).toEqual(['01-06', '01-13', '01-20', '01-27']);
    // Et vers un 31 : la série tombe bien le 31, ou le dernier jour du mois.
    await saveSeries(db, 1, '2027-01-27', event({ day: '2027-01-31', repeat: 'monthly' }), NOW);
    expect(await days('2027-03-31')).toEqual(['01-31', '02-28', '03-31']);
  });
  test('mensuelle : déplacer le 15 au 20 déplace tous les mois, jours retirés compris', async () => {
    await saveEvent(db, null, event({ day: '2027-01-15', repeat: 'monthly' }), NOW);
    await skipOccurrence(db, 1, '2027-02-15');
    await saveSeries(db, 1, '2027-03-15', event({ day: '2027-03-20', repeat: 'monthly' }), NOW);
    expect(await days('2027-04-30')).toEqual(['01-20', '03-20', '04-20']);
  });
  test('modifier le titre d’une occurrence ne change aucun jour', async () => {
    for (const repeat of ['daily', 'weekdays', 'days:1001000', 'weekly', 'monthly', 'yearly'] as const) {
      const id = await saveEvent(db, null, event({ day: '2027-01-28', repeat }), NOW);
      const before = await listEventsBetween(db, '2027-01-01', '2028-03-31');
      const touched = before.at(-1)!;
      await saveSeries(db, id, touched.day, { ...touched, title: 'Autre' }, NOW);
      const after = await listEventsBetween(db, '2027-01-01', '2028-03-31');
      expect(after).toEqual(before.map((row) => ({ ...row, title: 'Autre' })));
      await db.runAsync('DELETE FROM events');
    }
  });
  test('une série sans plus aucun jour disparaît', async () => {
    await saveEvent(db, null, event({ repeat: 'weekly', repeat_until: '2027-01-11' }), NOW);
    await skipOccurrence(db, 1, '2027-01-04');
    expect(await getShownDay(db, 1, '2027-01-01')).toBe('2027-01-11');
    await skipOccurrence(db, 1, '2027-01-11');
    expect(await getEvent(db, 1)).toBeNull();
  });
});

describe('glisser un événement', () => {
  test('se cale au quart d’heure, garde la durée et reste dans la journée', () => {
    expect(shiftTime('10:10', '11:40', 0)).toEqual({ start_time: '10:10', end_time: '11:40' });
    expect(shiftTime('10:10', '11:40', 30)).toEqual({ start_time: '10:45', end_time: '12:15' });
    expect(shiftTime('10:00', '11:30', 900)).toEqual({ start_time: '22:15', end_time: '23:45' });
    expect(shiftTime('10:00', null, -900)).toEqual({ start_time: '00:00', end_time: null });
    expect(shiftTime('00:00', '23:59', 60)).toEqual({ start_time: '00:00', end_time: '23:59' });
  });
  test('événement simple, puis annulation', async () => {
    await saveEvent(db, null, event({}), NOW);
    const before = await getEvent(db, 1);
    const undo = await moveEvent(db, before!, { day: '2027-01-06', start_time: '14:00' }, 'one', NOW);
    expect(await getEvent(db, 1)).toMatchObject({ day: '2027-01-06', start_time: '14:00', end_time: '15:30', color: '#338CED' });
    await undoMove(db, undo!, NOW);
    expect(await getEvent(db, 1)).toEqual(before);
  });
  test('une seule occurrence, puis annulation', async () => {
    await saveEvent(db, null, event({ repeat: 'weekly', repeat_until: '2027-01-18' }), NOW);
    const undo = await moveEvent(db, await at('2027-01-11'), { day: '2027-01-12', start_time: '09:00' }, 'one', NOW);
    expect(await days()).toEqual(['01-04', '01-12', '01-18']);
    expect((await at('2027-01-12')).repeat).toBeNull();
    await undoMove(db, undo!, NOW);
    expect(await days()).toEqual(['01-04', '01-11', '01-18']);
  });
  test('toute la série : le jour coché est remplacé, le début et les jours retirés suivent', async () => {
    await saveEvent(db, null, event({ repeat: 'days:1010000', repeat_until: '2027-01-20' }), NOW);
    await skipOccurrence(db, 1, '2027-01-13');
    const undo = await moveEvent(db, await at('2027-01-20'), { day: '2027-01-21', start_time: '10:10' }, 'all', NOW);
    expect(await days()).toEqual(['01-04', '01-07', '01-11', '01-18', '01-21']);
    await undoMove(db, undo!, NOW);
    expect(await days()).toEqual(['01-04', '01-06', '01-11', '01-18', '01-20']);
  });
  test('déplacer la première occurrence au cours de la semaine ne perd aucun jour', async () => {
    await saveEvent(db, null, event({ repeat: 'days:1010000', repeat_until: '2027-01-15' }), NOW);
    await moveEvent(db, await at('2027-01-04'), { day: '2027-01-08', start_time: '10:10' }, 'all', NOW);
    expect(await days()).toEqual(['01-06', '01-08', '01-13', '01-15']);
  });
  test('dernière occurrence séparée puis annulée : la série revient', async () => {
    await saveEvent(db, null, event({ repeat: 'weekly', repeat_until: '2027-01-04' }), NOW);
    const undo = await moveEvent(db, await at('2027-01-04'), { day: '2027-01-05', start_time: '10:10' }, 'one', NOW);
    expect(await getEvent(db, 1)).toBeNull();
    await undoMove(db, undo!, NOW);
    expect(await getEvent(db, 1)).toMatchObject({ title: 'Cours', repeat: 'weekly' });
    expect(await days()).toEqual(['01-04']);
  });
  test('une série quotidienne ne change pas de jour en entier', async () => {
    await saveEvent(db, null, event({ repeat: 'daily' }), NOW);
    const row = await at('2027-01-06');
    expect(canMoveSeries(row, { day: '2027-01-07', start_time: '10:10' })).toBe(false);
    expect(canMoveSeries(row, { day: '2027-01-07', start_time: '12:00' })).toBe(true);
    expect(moveRepeat('weekdays', '2027-01-08', '2027-01-09')).toBe('days:1111010');
  });
});
