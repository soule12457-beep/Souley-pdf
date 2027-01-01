import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { colors, durations, radius, spacing } from '@/theme';

/** En dessous, montrer un chargement ne ferait que clignoter. */
const DELAY_MS = 250;

/** Emplacements du contenu, montrés seulement si la lecture se fait attendre. */
export function Loading() {
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.set(withDelay(DELAY_MS, withTiming(1, { duration: durations.normal })));
  }, [opacity]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View accessibilityLabel="Chargement" style={[styles.root, animated]}>
      <View style={[styles.block, styles.tall]} />
      <View style={styles.block} />
      <View style={styles.block} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  block: { height: 72, borderRadius: radius.xl, backgroundColor: colors.card },
  tall: { height: 160 },
});
