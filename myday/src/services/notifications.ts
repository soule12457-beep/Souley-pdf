import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { Db } from '@/database/types';

import { isDue, planReminders, type PlannedReminder } from './reminderPlan';

const CHANNEL_ID = 'rappels';
const ID_PREFIX = 'myday-';
const FOCUS_END_ID = 'myday-focus-end';

// Les notifications locales n'existent pas dans l'aperçu web de développement.
const isSupported = Platform.OS !== 'web';

export async function setupNotifications(): Promise<void> {
  if (!isSupported) return;
  Notifications.setNotificationHandler({
    // Appelé seulement quand l'application est affichée : la fin de session a alors déjà son propre signal.
    handleNotification: async ({ request }) => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: request.identifier !== FOCUS_END_ID,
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
  // Android fige le son d'un canal à sa création : il en faut un par choix de l'utilisateur.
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

function toTrigger({ trigger, channel }: PlannedReminder): Notifications.NotificationTriggerInput {
  const channelId = channel ?? CHANNEL_ID;
  if (trigger.kind === 'date') {
    return {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: trigger.at,
      channelId,
    };
  }
  return {
    type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
    weekday: trigger.weekday,
    hour: trigger.hour,
    minute: trigger.minute,
    channelId,
  };
}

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
      upToDate.add(identifier);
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
        sound: reminder.channel !== 'focus-discret',
        data: { url: reminder.url, signature: signatures.get(reminder.id) },
      },
      trigger: toTrigger(reminder),
    });
  }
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
