import * as Haptics from 'expo-haptics';

/** `light` : seulement ce qui change quelque chose. `full` : aussi les choix et les bascules. */
export type HapticLevel = 'off' | 'light' | 'full';

let level: HapticLevel = 'full';

/** Suit le choix « Vibrations » des réglages. */
export const setHapticLevel = (value: HapticLevel) => {
  level = value;
};

// Certains téléphones n'ont pas de vibreur : l'action continue sans retour tactile.
const ignore = () => undefined;

/** Une action vient d'être faite : cocher, déplacer, accepter. */
export const hapticTick = () => {
  if (level !== 'off') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(ignore);
};

/** Simple choix : onglet, jour, couleur. Le retour le plus léger. */
export const hapticSelect = () => {
  if (level === 'full') Haptics.selectionAsync().catch(ignore);
};

export const hapticSuccess = () => {
  if (level !== 'off') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(ignore);
};
