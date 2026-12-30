import { StyleSheet, Text, type TextProps } from 'react-native';

import { colors, fonts } from '@/theme';

type Variant = 'figure' | 'title' | 'section' | 'heading' | 'body' | 'label' | 'caption';

export interface AppTextProps extends TextProps {
  variant?: Variant;
  muted?: boolean;
  /** Chiffres de largeur fixe, pour les heures et les compteurs. */
  tabular?: boolean;
}

export function AppText({ variant = 'body', muted = false, tabular = false, style, ...props }: AppTextProps) {
  return (
    <Text
      maxFontSizeMultiplier={1.3}
      style={[styles.base, styles[variant], muted && styles.muted, tabular && styles.tabular, style]}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  base: { color: colors.text },
  muted: { color: colors.textMuted },
  tabular: { fontVariant: ['tabular-nums'] },
  figure: { fontFamily: fonts.title, fontSize: 24, lineHeight: 30, letterSpacing: -0.6 },
  title: { fontFamily: fonts.title, fontSize: 26, lineHeight: 33, letterSpacing: -0.7 },
  section: { fontFamily: fonts.titleMedium, fontSize: 17, lineHeight: 23, letterSpacing: -0.3 },
  heading: { fontFamily: fonts.titleMedium, fontSize: 16, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  label: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
});
