import { useId, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { colors, radius, spacing } from '@/theme';

/** Surface mise en avant, une seule par écran : un dégradé violet qui se fond dans la carte. */
export function HeroSurface({ children }: { children: ReactNode }) {
  const id = useId();
  return (
    <View style={styles.root}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0.9" y2="1">
            <Stop offset="0" stopColor={colors.accentDeep} />
            <Stop offset="0.75" stopColor={colors.card} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    marginHorizontal: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: '#332D55',
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
});
