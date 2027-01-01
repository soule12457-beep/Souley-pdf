export const colors = {
  background: '#0D0E11',
  /** Surface posée sur le fond : groupes de réglages, champs, panneaux. */
  card: '#15161A',
  cardRaised: '#1D1F24',
  pressed: '#24262C',
  border: '#24262C',
  /** Contour des cartes, à peine visible. */
  outline: '#1F2128',
  borderStrong: '#3A3D46',
  text: '#F1F1F4',
  textMuted: '#A2A5B0',
  textFaint: '#80838F',
  /** Violet des textes, icônes et tracés. */
  accent: '#A898FA',
  /** Violet des surfaces pleines, assez foncé pour un texte blanc. */
  accentFill: '#7059DC',
  /** Départ du dégradé de la carte de synthèse. */
  accentDeep: '#2E2656',
  accentSoft: 'rgba(168, 152, 250, 0.13)',
  onAccent: '#FFFFFF',
  success: '#6CC79A',
  warning: '#E9B25C',
  danger: '#F08A7E',
  dangerSoft: 'rgba(240, 138, 126, 0.13)',
  backdrop: 'rgba(5, 5, 8, 0.66)',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 22, full: 999 } as const;

/** Une police par graisse : Android n'applique pas `fontWeight` à une police personnalisée. */
export const fonts = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
  /** Titres et grands chiffres. */
  title: 'PlusJakartaSans_700Bold',
  titleMedium: 'PlusJakartaSans_600SemiBold',
} as const;

/** Marge horizontale commune à tous les écrans. */
export const gutter = 20;

/** Taille minimale d'une zone tactile (recommandation Android). */
export const touchTarget = 48;

export const durations = { fast: 140, normal: 220 } as const;

/**
 * Couleurs des projets, habitudes et événements : lisibles sur le fond sombre comme sous une coche blanche.
 * Les valeurs sont enregistrées dans la base ; en retirer une laisserait des éléments sans couleur cochée.
 */
export const itemColors = [
  { value: '#9887EF', label: 'Violet' },
  { value: '#5B72F2', label: 'Indigo' },
  { value: '#338CED', label: 'Bleu' },
  { value: '#1E9CC0', label: 'Ciel' },
  { value: '#00A888', label: 'Turquoise' },
  { value: '#3D9F4B', label: 'Vert' },
  { value: '#8C962A', label: 'Olive' },
  { value: '#D28E05', label: 'Ambre' },
  { value: '#E76624', label: 'Orange' },
  { value: '#EE7F73', label: 'Corail' },
  { value: '#DB4040', label: 'Rouge' },
  { value: '#B5476A', label: 'Framboise' },
  { value: '#E24D8B', label: 'Rose' },
  { value: '#C44FD0', label: 'Magenta' },
  { value: '#9652D0', label: 'Prune' },
  { value: '#A8764A', label: 'Brun' },
  { value: '#6383B5', label: 'Ardoise' },
  { value: '#8A8C94', label: 'Gris' },
] as const;

export const defaultItemColor = itemColors[0].value;

/** Même couleur, transparente : `tint('#9887EF', 0.2)`. */
export const tint = (hex: string, opacity: number) =>
  `${hex}${Math.round(opacity * 255)
    .toString(16)
    .padStart(2, '0')}`;

/** Couleur à enregistrer pour un événement : le violet reste l'accent du thème. */
export const toTone = (color: string) => (color === defaultItemColor ? null : color);

/**
 * Couleurs d'un événement, les mêmes sur tous les écrans : l'accent du thème, ou celle que l'utilisateur
 * a choisie (`tone`), atténuée pour les fonds.
 */
export function eventTone(tone: string | null) {
  const main = tone ?? colors.accent;
  return {
    /** Barres, repères et icônes. */
    main,
    /** Fond des grandes cartes. */
    soft: tint(main, 0.14),
    /** Fond des blocs de l'agenda. */
    fill: tint(main, 0.24),
  };
}
