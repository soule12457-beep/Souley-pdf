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

/** Couleurs des projets et habitudes (palette vérifiée pour le daltonisme sur fond sombre). */
export const itemColors = [
  { value: '#9887EF', label: 'Violet' },
  { value: '#E76624', label: 'Orange' },
  { value: '#00A888', label: 'Turquoise' },
  { value: '#D28E05', label: 'Ambre' },
  { value: '#E24D8B', label: 'Rose' },
  { value: '#338CED', label: 'Bleu' },
] as const;

export const defaultItemColor = itemColors[0].value;

/** Même couleur, transparente : `tint('#9887EF', 0.2)`. */
export const tint = (hex: string, opacity: number) =>
  `${hex}${Math.round(opacity * 255)
    .toString(16)
    .padStart(2, '0')}`;

/** Identité des événements, la même sur tous les écrans : l'accent du thème, atténué pour les fonds. */
export const eventTone = {
  /** Barres, repères et icônes. */
  main: colors.accent,
  /** Fond des grandes cartes. */
  soft: tint(colors.accent, 0.14),
  /** Fond des blocs de l'agenda. */
  fill: tint(colors.accent, 0.24),
} as const;
