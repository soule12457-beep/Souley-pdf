import type { IconName } from '@/components/Icon';

/** `name` est la valeur enregistrée depuis la première version : ne pas la modifier. */
export const HABIT_ICONS = [
  { name: 'star', icon: 'star', label: 'Étoile' },
  { name: 'book', icon: 'book-open', label: 'Lecture' },
  { name: 'barbell', icon: 'dumbbell', label: 'Sport' },
  { name: 'walk', icon: 'footprints', label: 'Marche' },
  { name: 'bike', icon: 'bike', label: 'Vélo' },
  { name: 'water', icon: 'droplet', label: 'Eau' },
  { name: 'nutrition', icon: 'apple', label: 'Alimentation' },
  { name: 'pill', icon: 'pill', label: 'Traitement' },
  { name: 'bed', icon: 'bed', label: 'Sommeil' },
  { name: 'leaf', icon: 'leaf', label: 'Détente' },
  { name: 'heart', icon: 'heart', label: 'Bien-être' },
  { name: 'brain', icon: 'brain', label: 'Mental' },
  { name: 'school', icon: 'graduation-cap', label: 'Étude' },
  { name: 'languages', icon: 'languages', label: 'Langues' },
  { name: 'code', icon: 'code', label: 'Code' },
  { name: 'musical-notes', icon: 'music', label: 'Musique' },
  { name: 'brush', icon: 'brush', label: 'Création' },
  { name: 'wallet', icon: 'wallet', label: 'Budget' },
] as const satisfies readonly { name: string; icon: IconName; label: string }[];

export const habitIcon = (name: string): IconName =>
  HABIT_ICONS.find((item) => item.name === name)?.icon ?? 'star';
