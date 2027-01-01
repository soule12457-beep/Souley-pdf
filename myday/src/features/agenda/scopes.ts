/** Ce que touche la modification ou la suppression d'un événement répété. */
export const SCOPES = [
  { value: 'one', label: 'Cet événement seulement', icon: 'calendar' },
  { value: 'all', label: 'Toute la série', icon: 'repeat' },
] as const;
