import createIconSet from '@expo/vector-icons/createIconSet';

import { colors } from '@/theme';

import { iconGlyphs } from './iconGlyphs';

export type IconName = keyof typeof iconGlyphs;

export const iconFont = { Lucide: require('../../assets/fonts/lucide.ttf') as number };

const LucideIcon = createIconSet(iconGlyphs, 'Lucide', iconFont.Lucide);

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
}

/** Icône décorative : le texte ou le bouton qui l'entoure porte le nom lu par les lecteurs d'écran. */
export function Icon({ name, size = 20, color = colors.textMuted }: IconProps) {
  return (
    <LucideIcon
      name={name}
      size={size}
      color={color}
      allowFontScaling={false}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    />
  );
}
