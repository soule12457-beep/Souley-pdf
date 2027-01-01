import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { Db } from '@/database/types';

import { isDue, planReminders, type PlannedReminder, type ReminderTarget } from './reminderPlan';

const CHANNEL_ID = 'rappels';
const ID_PREFIX = 'myday-';

/**
 * Boutons sous chaque type de rappel. Ils ouvrent l'application : c'est le seul moyen sûr
 * d'enregistrer l'action même quand Android l'a fermée.
 */
export const DONE_ACTION = 'done';
export const SNOOZE_ACTION = 'snooze';
const DONE = { identifier: DONE_ACTION, buttonTitle: 'Terminer' };
const SNOOZE = { identifier: SNOOZE_ACTION, buttonTitle: 'Dans 10 min' };
const CATEGORIES: Record<ReminderTarget['kind'], { id: string; actions: Notifications.NotificationAction[] }> = {
  task: { id: 'tache', actions: [DONE, SNOOZE] },
  event: { id: 'evenement', actions: [SNOOZE] },
  habit: { id: 'habitude', actions: [{ ...DONE, buttonTitle: "C'est fait" }] },
};

// Les notifications locales n'existent pas dans l'aperçu web de développement.
const isSupported = Platform.OS !== 'web';

export async function setupNotifications(): Promise<void> {
  if (!isSupported) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Rappels',
    description: 'Tâches, événements et habitudes',
    // eslint-disable-next-line import/namespace -- export bien présent, mal résolu par la règle
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 150, 250],
    lightColor: '#A78BFA',
  });
  // Utilisés par le module `live-timer`. Android fige le son d'un canal à sa création : il en faut un par choix de l'utilisateur.
  for (const [id, name, sound] of [
    ['focus', 'Fin de session Focus', 'focus_fin.wav'],
    ['focus-discret', 'Fin de session Focus, sans son', null],
  ] as const) {
    await Notifications.setNotificationChannelAsync(id, {
      name,
      sound,
      // eslint-disable-next-line import/namespace -- export bien présent, mal résolu par la règle
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      lightColor: '#A78BFA',
    });
  }
  for (const { id, actions } of Object.values(CATEGORIES)) {
    await Notifications.setNotificationCategoryAsync(id, actions);
  }
}

export type NotificationStatus = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export async function getNotificationStatus(): Promise<NotificationStatus> {
  if (!isSupported) return 'unsupported';
  const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
  if (granted) return 'granted';
  return canAskAgain ? 'undetermined' : 'denied';
}

/** Demande l'autorisation si nécessaire. À appeler quand l'utilisateur active un rappel. */
export async function requestNotificationPermission(): Promise<NotificationStatus> {
  if ((await getNotificationStatus()) === 'undetermined') {
    await Notifications.requestPermissionsAsync();
  }
  return getNotificationStatus();
}

function toTrigger({ trigger }: PlannedReminder): Notifications.NotificationTriggerInput {
  if (trigger.kind === 'date') {
    return {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: trigger.at,
      channelId: CHANNEL_ID,
    };
  }
  return {
    type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
    weekday: trigger.weekday,
    hour: trigger.hour,
    minute: trigger.minute,
    channelId: CHANNEL_ID,
  };
}

/**
 * « Forcer l'arrêt » et certains économiseurs de batterie effacent les alarmes d'Android sans vider la liste
 * d'Expo : à chaque démarrage, tout est donc reprogrammé une fois, même ce qui semble à jour.
 */
let armed = false;

async function applyPlan(db: Db): Promise<void> {
  const now = Date.now();
  const planned = await planReminders(db, now);
  const signatures = new Map(planned.map((reminder) => [reminder.id, JSON.stringify(reminder)]));
  const upToDate = new Set<string>();

  for (const { identifier, content } of await Notifications.getAllScheduledNotificationsAsync()) {
    if (!identifier.startsWith(ID_PREFIX)) continue;
    const { signature } = content.data ?? {};
    // Son heure vient de passer : Android est en train de l'afficher, il ne faut plus y toucher.
    if (isDue(signature, now)) continue;
    if (signatures.get(identifier) === signature) {
      if (armed) upToDate.add(identifier);
    } else {
      await Notifications.cancelScheduledNotificationAsync(identifier);
    }
  }

  for (const reminder of planned) {
    if (upToDate.has(reminder.id)) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: reminder.id,
      content: {
        title: reminder.title,
        body: reminder.body,
        sound: true,
        categoryIdentifier: reminder.target && CATEGORIES[reminder.target.kind].id,
        data: { url: reminder.url, target: reminder.target, signature: signatures.get(reminder.id) },
      },
      trigger: toTrigger(reminder),
    });
  }
  armed = true;
}

let queue: Promise<void> = Promise.resolve();

/**
 * Aligne les notifications programmées sur le contenu de la base : ajoute celles qui manquent,
 * remplace celles qui ont changé, retire les autres. Les appels passent l'un après l'autre.
 */
export function syncReminders(db: Db): Promise<void> {
  if (!isSupported) return Promise.resolve();
  queue = queue
    .then(() => applyPlan(db))
    .catch((error: unknown) => console.warn('Rappels non synchronisés', error));
  return queue;
}
