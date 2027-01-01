import type { IconName } from '@/components/Icon';

interface HabitIcon {
  /** Valeur enregistrée dans la base : ne jamais la modifier. */
  name: string;
  icon: IconName;
  label: string;
}

/** Icônes proposées, rangées par thème. */
export const HABIT_ICON_GROUPS: readonly { title: string; icons: readonly HabitIcon[] }[] = [
  {
    title: 'Santé',
    icons: [
      { name: 'heart', icon: 'heart', label: 'Bien-être' },
      { name: 'water', icon: 'droplet', label: 'Eau' },
      { name: 'pill', icon: 'pill', label: 'Traitement' },
      { name: 'bed', icon: 'bed', label: 'Sommeil' },
      { name: 'pulse', icon: 'heart-pulse', label: 'Cœur' },
      { name: 'stethoscope', icon: 'stethoscope', label: 'Médecin' },
      { name: 'scale', icon: 'scale', label: 'Poids' },
      { name: 'shower', icon: 'shower-head', label: 'Douche' },
      { name: 'bath', icon: 'bath', label: 'Bain' },
      { name: 'smile', icon: 'smile', label: 'Bonne humeur' },
      { name: 'eye', icon: 'eye', label: 'Yeux' },
      { name: 'no-smoking', icon: 'cigarette-off', label: 'Sans tabac' },
      { name: 'no-alcohol', icon: 'wine-off', label: 'Sans alcool' },
      { name: 'no-candy', icon: 'candy-off', label: 'Sans sucre' },
    ],
  },
  {
    title: 'Sport',
    icons: [
      { name: 'barbell', icon: 'dumbbell', label: 'Sport' },
      { name: 'walk', icon: 'footprints', label: 'Marche' },
      { name: 'bike', icon: 'bike', label: 'Vélo' },
      { name: 'swim', icon: 'waves', label: 'Natation' },
      { name: 'stretch', icon: 'person-standing', label: 'Étirements' },
      { name: 'mountain', icon: 'mountain', label: 'Randonnée' },
      { name: 'ball', icon: 'volleyball', label: 'Ballon' },
      { name: 'muscle', icon: 'biceps-flexed', label: 'Musculation' },
      { name: 'trophy', icon: 'trophy', label: 'Compétition' },
      { name: 'medal', icon: 'medal', label: 'Médaille' },
      { name: 'target', icon: 'target', label: 'Objectif' },
      { name: 'timer', icon: 'timer', label: 'Chrono' },
      { name: 'flame', icon: 'flame', label: 'Effort' },
    ],
  },
  {
    title: 'Esprit',
    icons: [
      { name: 'star', icon: 'star', label: 'Étoile' },
      { name: 'book', icon: 'book-open', label: 'Lecture' },
      { name: 'leaf', icon: 'leaf', label: 'Détente' },
      { name: 'brain', icon: 'brain', label: 'Mental' },
      { name: 'school', icon: 'graduation-cap', label: 'Étude' },
      { name: 'languages', icon: 'languages', label: 'Langues' },
      { name: 'notebook', icon: 'notebook-pen', label: 'Journal' },
      { name: 'prayer', icon: 'hand-helping', label: 'Prière' },
      { name: 'moon', icon: 'moon-star', label: 'Spiritualité' },
      { name: 'sunrise', icon: 'sunrise', label: 'Lever tôt' },
      { name: 'sun', icon: 'sun', label: 'Soleil' },
      { name: 'sparkles', icon: 'sparkles', label: 'Gratitude' },
      { name: 'lightbulb', icon: 'lightbulb', label: 'Idées' },
      { name: 'calculator', icon: 'calculator', label: 'Calcul' },
      { name: 'science', icon: 'atom', label: 'Science' },
      { name: 'globe', icon: 'globe', label: 'Monde' },
    ],
  },
  {
    title: 'Repas',
    icons: [
      { name: 'nutrition', icon: 'apple', label: 'Fruits' },
      { name: 'salad', icon: 'salad', label: 'Repas équilibré' },
      { name: 'carrot', icon: 'carrot', label: 'Légumes' },
      { name: 'cook', icon: 'cooking-pot', label: 'Cuisine' },
      { name: 'utensils', icon: 'utensils', label: 'Repas' },
      { name: 'coffee', icon: 'coffee', label: 'Café' },
      { name: 'milk', icon: 'milk', label: 'Lait' },
      { name: 'fish', icon: 'fish', label: 'Poisson' },
      { name: 'egg', icon: 'egg', label: 'Œuf' },
    ],
  },
  {
    title: 'Maison',
    icons: [
      { name: 'house', icon: 'house', label: 'Maison' },
      { name: 'clean', icon: 'brush-cleaning', label: 'Ménage' },
      { name: 'laundry', icon: 'washing-machine', label: 'Lessive' },
      { name: 'clothes', icon: 'shirt', label: 'Vêtements' },
      { name: 'shopping', icon: 'shopping-cart', label: 'Courses' },
      { name: 'plant', icon: 'sprout', label: 'Plantes' },
      { name: 'flower', icon: 'flower-2', label: 'Fleurs' },
      { name: 'dog', icon: 'dog', label: 'Chien' },
      { name: 'cat', icon: 'cat', label: 'Chat' },
      { name: 'baby', icon: 'baby', label: 'Bébé' },
      { name: 'recycle', icon: 'recycle', label: 'Recyclage' },
      { name: 'trash', icon: 'trash-2', label: 'Poubelles' },
      { name: 'repair', icon: 'hammer', label: 'Bricolage' },
      { name: 'car', icon: 'car', label: 'Voiture' },
    ],
  },
  {
    title: 'Travail et argent',
    icons: [
      { name: 'code', icon: 'code', label: 'Code' },
      { name: 'wallet', icon: 'wallet', label: 'Budget' },
      { name: 'work', icon: 'briefcase', label: 'Travail' },
      { name: 'laptop', icon: 'laptop', label: 'Ordinateur' },
      { name: 'mail', icon: 'mail', label: 'E-mails' },
      { name: 'phone', icon: 'phone', label: 'Appels' },
      { name: 'piggy', icon: 'piggy-bank', label: 'Épargne' },
      { name: 'coins', icon: 'coins', label: 'Dépenses' },
      { name: 'folder', icon: 'folder', label: 'Dossiers' },
      { name: 'write', icon: 'pen-line', label: 'Écriture' },
      { name: 'clock', icon: 'alarm-clock', label: 'Ponctualité' },
    ],
  },
  {
    title: 'Loisirs et proches',
    icons: [
      { name: 'musical-notes', icon: 'music', label: 'Musique' },
      { name: 'brush', icon: 'brush', label: 'Création' },
      { name: 'palette', icon: 'palette', label: 'Dessin' },
      { name: 'camera', icon: 'camera', label: 'Photo' },
      { name: 'film', icon: 'film', label: 'Films' },
      { name: 'game', icon: 'gamepad-2', label: 'Jeux' },
      { name: 'guitar', icon: 'guitar', label: 'Guitare' },
      { name: 'piano', icon: 'piano', label: 'Piano' },
      { name: 'podcast', icon: 'mic', label: 'Voix' },
      { name: 'puzzle', icon: 'puzzle', label: 'Puzzle' },
      { name: 'sewing', icon: 'scissors', label: 'Couture' },
      { name: 'travel', icon: 'plane', label: 'Voyage' },
      { name: 'friends', icon: 'users', label: 'Amis' },
      { name: 'give', icon: 'hand-heart', label: 'Entraide' },
      { name: 'gift', icon: 'gift', label: 'Cadeaux' },
      { name: 'chat', icon: 'message-circle', label: 'Messages' },
      { name: 'no-phone', icon: 'phone-off', label: 'Sans téléphone' },
    ],
  },
];

const ALL = HABIT_ICON_GROUPS.flatMap((group) => group.icons);

export const DEFAULT_HABIT_ICON = 'star';

/** Les plus courantes, montrées directement dans le formulaire. */
const COMMON = [
  'star', 'book', 'barbell', 'walk', 'bike', 'water', 'nutrition', 'pill', 'bed', 'leaf', 'heart', 'brain',
];

const find = (name: string) => ALL.find((item) => item.name === name);

export const habitIcon = (name: string): IconName => find(name)?.icon ?? 'star';

/** Choix rapides : l'icône actuelle y figure toujours, quitte à prendre la dernière place. */
export function quickIcons(current: string): HabitIcon[] {
  const names = COMMON.includes(current) || !find(current) ? COMMON : [...COMMON.slice(0, -1), current];
  return names.map((name) => find(name)!);
}
