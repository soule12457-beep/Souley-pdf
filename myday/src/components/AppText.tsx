import { StyleSheet, Text, type TextProps } from 'react-native';

import { colors } from '@/theme';

type Variant = 'title' | 'heading' | 'body' | 'label' | 'caption';

export interface AppTextProps extends TextProps {
  variant?: Variant;
  muted?: boolean;
}

export function AppText({ variant = 'body', muted = false, style, ...props }: AppTextProps) {
  return (
    <Text maxFontSizeMultiplier={1.4} style={[styles.base, styles[variant], muted && styles.muted, style]} {...props} />
  );
}

const styles = StyleSheet.create({
  base: { color: colors.text },
  muted: { color: colors.textMuted },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '700' },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22 },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 18 },
});
