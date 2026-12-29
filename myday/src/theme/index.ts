export const colors = {
  background: '#121316',
  card: '#1C1D22',
  cardRaised: '#26272E',
  border: '#30323A',
  text: '#F2F2F5',
  textMuted: '#A3A5B1',
  accent: '#A78BFA',
  accentSoft: 'rgba(167, 139, 250, 0.16)',
  onAccent: '#17121F',
  success: '#6FCF97',
  warning: '#F2B45A',
  danger: '#F28B82',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 8, md: 12, lg: 16, full: 999 } as const;

/** Taille minimale d'une zone tactile (recommandation Android). */
export const touchTarget = 48;

/** Couleurs des projets, habitudes et événements (palette vérifiée pour le daltonisme sur fond sombre). */
export const itemColors = [
  { value: '#9887EF', label: 'Violet' },
  { value: '#E76624', label: 'Orange' },
  { value: '#00A888', label: 'Turquoise' },
  { value: '#D28E05', label: 'Ambre' },
  { value: '#E24D8B', label: 'Rose' },
  { value: '#338CED', label: 'Bleu' },
] as const;

export const defaultItemColor = itemColors[0].value;
