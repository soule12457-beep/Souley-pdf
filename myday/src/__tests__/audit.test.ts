import { createTestDb } from '@/database/testDb';
import {
  canMoveSeries, listEventsBetween, moveEvent, saveEvent, skipOccurrence, undoMove, type EventInput,
} from '@/features/agenda/repository';
import { parseQuickTask } from '@/features/tasks/quickParse';
import { saveTask, setTaskDone } from '@/features/tasks/repository';
import { planReminders } from '@/services/reminderPlan';
import { snoozeReminder } from '@/services/snooze';
import { addDays, fromDayKey, toDayKey } from '@/utils/dates';
import { daysOf, moveRepeat, type Repeat } from '@/utils/recurrence';

/** Vendredi. */
const TODAY = '2027-01-01';
const EVENT: EventInput = {
  title: 'Série', notes: '', location: '', color: '#9887EF', day: TODAY, start_time: '10:00', end_time: '11:00',
  reminder_minutes: null, repeat: null, repeat_until: null,
};

describe('phrases en français', () => {
  const read = (text: string, isEvent = false) => {
    const { title, date, time, end, repeat, days } = parseQuickTask(text, TODAY, new Set(), isEvent);
    return [title, date, time, end ?? days ?? repeat];
  };

  test.each([
    ['Dentiste mardi 5 janvier à 14h30', 'Dentiste', '2027-01-05', '14:30'],
    ['RDV mardi 12', 'RDV', '2027-01-12', null],
    ['Dentiste le 5 à 14h', 'Dentiste', '2027-01-05', '14:00'],
    ['Fête le 31', 'Fête', '2027-01-31', null],
    ['Mariage 15 juin 2028', 'Mariage', '2028-06-15', null],
    ['Impôts 12/03/2027', 'Impôts', '2027-03-12', null],
    ['Anniversaire 3 fevrier', 'Anniversaire', '2027-02-03', null],
    ['Vacances 2 aout', 'Vacances', '2027-08-02', null],
    ['RDV apres demain', 'RDV', '2027-01-03', null],
    ['Dentiste demain 15h', 'Dentiste', '2027-01-02', '15:00'],
    ['Dentiste demain a 15h', 'Dentiste', '2027-01-02', '15:00'],
    ['Dentiste demain a 15h30', 'Dentiste', '2027-01-02', '15:30'],
    ['Déjeuner demain à midi', 'Déjeuner', '2027-01-02', '12:00'],
    ['Réveil à 5h30', 'Réveil', TODAY, '05:30'],
  ])('%s', (text, title, date, time) => {
    expect(read(text)).toEqual([title, date, time, null]);
    expect(read(text, true)).toEqual([title, date, time, null]);
  });

  test.each([
    'Acheter 1/2 litre de lait', 'Film 1h30', 'Paul a 2h de retard', 'Payer 12/13', 'Appeler 06/12/34/56',
    'Lire le 3 articles', 'Facture 3 mars 2024', 'Rendez-vous 31 avril',
  ])('« %s » n’est ni une date ni une heure', (text) => {
    expect(read(text)).toEqual([text, null, null, null]);
  });

  test('une durée ne devient pas une heure', () => {
    expect(read('Travailler 2h demain')).toEqual(['Travailler 2h', '2027-01-02', null, null]);
    expect(read('Demain 2h de sport')).toEqual(['2h de sport', '2027-01-02', null, null]);
  });

  test('un créneau donne le début et la fin d’un événement, et reste écrit dans une tâche', () => {
    expect(read('Réunion de 14h à 16h', true)).toEqual(['Réunion', TODAY, '14:00', '16:00']);
    expect(read('Réunion de 14 à 16h', true)).toEqual(['Réunion', TODAY, '14:00', '16:00']);
    expect(read('Réunion lundi 9h-10h30', true)).toEqual(['Réunion', '2027-01-04', '09:00', '10:30']);
    expect(read('Réunion de 14h à 16h')).toEqual(['Réunion de 14h à 16h', TODAY, '14:00', null]);
    expect(read('Garde de 22h à 6h', true)).toEqual(['Garde de 22h à 6h', TODAY, '22:00', null]);
  });

  test('plusieurs jours de la semaine, ou un jour du mois', () => {
    expect(read('Sport tous les lundis et jeudis à 18h', true)).toEqual(['Sport', '2027-01-04', '18:00', 'days:1001000']);
    // Une tâche ne sait pas se répéter ainsi : rien n’est perdu ni inventé.
    expect(read('Sport tous les lundis et jeudis')).toEqual(['Sport tous les lundis et jeudis', null, null, null]);
    expect(read('Loyer le 5 de chaque mois')).toEqual(['Loyer', '2027-01-05', null, 'monthly']);
  });

  test('ce que l’utilisateur a refusé reste dans le titre', () => {
    const kept = parseQuickTask('Réunion demain de 14h à 16h', TODAY, new Set(['time', 'date'] as const), true);
    expect(kept).toMatchObject({ title: 'Réunion demain de 14h à 16h', date: null, time: null, end: null });
  });
});

describe('séries déplacées', () => {
  const days = async (db: Awaited<ReturnType<typeof createTestDb>>) =>
    (await listEventsBetween(db, '2026-01-01', '2029-01-01')).map((event) => event.day);

  test('la dernière occurrence n’est pas perdue', async () => {
    const db = await createTestDb();
    await saveEvent(db, null, { ...EVENT, day: '2027-01-04', repeat: 'weekly', repeat_until: '2027-01-18' }, 0);
    const [first] = await listEventsBetween(db, '2027-01-04', '2027-01-04');
    await moveEvent(db, first!, { day: '2027-01-06', start_time: '10:00' }, 'all', 1);
    expect(await days(db)).toEqual(['2027-01-06', '2027-01-13', '2027-01-20']);
  });

  test('une occurrence posée sur un jour retiré reste visible', async () => {
    const db = await createTestDb();
    await saveEvent(db, null, { ...EVENT, day: '2027-01-04', repeat: 'days:1010000', repeat_until: '2027-01-15' }, 0);
    await skipOccurrence(db, 1, '2027-01-06');
    const [monday] = await listEventsBetween(db, '2027-01-04', '2027-01-04');
    await moveEvent(db, monday!, { day: '2027-01-06', start_time: '12:00' }, 'all', 1);
    expect(await days(db)).toContain('2027-01-06');
  });

  test('300 séries au hasard : l’arrivée est visible, rien n’est perdu, « Annuler » remet tout', async () => {
    let seed = 7;
    const random = (limit: number) => {
      seed = (seed * 48_271) % 2_147_483_647;
      return Math.floor((seed / 2_147_483_647) * limit);
    };
    const repeats: Repeat[] = ['daily', 'weekdays', 'weekly', 'monthly', 'yearly', 'days:1010000', 'days:0101011', 'days:0000001'];
    const db = await createTestDb();
    let checked = 0;
    for (let index = 0; index < 300; index += 1) {
      await db.execAsync('DELETE FROM events');
      const repeat = repeats[random(repeats.length)]!;
      const day = addDays(TODAY, random(60));
      const until = random(2) ? addDays(day, 20 + random(200)) : null;
      const id = await saveEvent(db, null, { ...EVENT, day, repeat, repeat_until: until }, 0);
      const list = () => listEventsBetween(db, '2026-06-01', '2028-06-01');
      const all = await list();
      if (all.length < 4) continue;
      await skipOccurrence(db, id, all[1 + random(2)]!.day);
      const before = await list();
      const event = before[random(Math.min(before.length, 8))]!;
      const to = { day: addDays(event.day, random(9) - 4), start_time: '12:00' };
      if (!canMoveSeries(event, to)) continue;
      const undo = (await moveEvent(db, event, to, 'all', 1))!;
      const after = await list();
      const label = `${repeat} ${day}→${until} : ${event.day}→${to.day}`;
      // Une série « tous les jours » ou déjà prévue ce jour-là garde ses jours : seule l'heure change.
      const shifted = daysOf(repeat) === null || moveRepeat(repeat, event.day, to.day) !== repeat;
      expect([label, after.some((item) => item.day === to.day)]).toEqual([label, true]);
      if (until && shifted) expect([label, after.length >= before.length]).toEqual([label, true]);
      await undoMove(db, undo, 2);
      expect([label, await list()]).toEqual([label, before]);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(200);
  });
});

describe('rappel reporté de part et d’autre de minuit', () => {
  const late = fromDayKey(TODAY, '23:58').getTime();
  const rings = async (db: Awaited<ReturnType<typeof createTestDb>>, now: number) =>
    (await planReminders(db, now)).filter((reminder) => reminder.id.startsWith('myday-snooze-')).map((reminder) => reminder.id);

  test.each([
    ['tâche', 'task-1'], ['événement', 'event-1'], ['occurrence d’une série', `event-2-${TODAY}`],
  ])('%s : il sonne quand même après minuit', async (_, key) => {
    const db = await createTestDb();
    await saveTask(db, null, {
      title: 'Tâche', notes: '', priority: 0, due_date: TODAY, due_time: '23:55', reminder_minutes: 0, project_id: null, repeat: null,
    }, 0);
    await saveEvent(db, null, { ...EVENT, start_time: '23:55', end_time: null, reminder_minutes: 0 }, 0);
    await saveEvent(db, null, { ...EVENT, start_time: '23:55', end_time: null, reminder_minutes: 0, repeat: 'daily' }, 0);
    await snoozeReminder(db, key, late);
    expect(await rings(db, late)).toEqual([`myday-snooze-${key}`]);
    expect(await rings(db, late + 4 * 60_000)).toEqual([`myday-snooze-${key}`]);
    expect(await rings(db, late + 11 * 60_000)).toEqual([]);
  });

  test('une tâche terminée entre-temps ne sonne plus', async () => {
    const db = await createTestDb();
    await saveTask(db, null, {
      title: 'Tâche', notes: '', priority: 0, due_date: TODAY, due_time: '23:55', reminder_minutes: 0, project_id: null, repeat: null,
    }, 0);
    await snoozeReminder(db, 'task-1', late);
    await setTaskDone(db, 1, true, late);
    expect(await rings(db, late + 4 * 60_000)).toEqual([]);
  });
});

test('ajouter des jours donne la même date que le calendrier du téléphone', () => {
  for (let shift = -1500; shift <= 1500; shift += 1) {
    const date = new Date(2027, 0, 1 + shift, 12);
    expect(addDays(TODAY, shift)).toBe(toDayKey(date));
  }
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
});
