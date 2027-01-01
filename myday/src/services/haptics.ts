import * as Haptics from 'expo-haptics';

let enabled = true;

/** Suit le choix « Vibrations » des réglages. */
export const setHapticsEnabled = (value: boolean) => {
  enabled = value;
};

// Certains téléphones n'ont pas de vibreur : l'action continue sans retour tactile.
export const hapticTick = () => {
  if (enabled) Haptics.selectionAsync().catch(() => undefined);
};

export const hapticSuccess = () => {
  if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
};
