import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { colors, durations, radius, touchTarget } from '@/theme';

import { Icon } from './Icon';

interface CheckButtonProps {
  checked: boolean;
  label: string;
  onToggle: () => void;
  /** Couleur une fois coché. */
  color?: string;
  /** Contour avant d'être coché, par exemple selon la priorité. */
  ringColor?: string;
  size?: number;
}

export function CheckButton({
  checked, label, onToggle, color = colors.accentFill, ringColor = colors.borderStrong, size = 22,
}: CheckButtonProps) {
  const fill = useAnimatedStyle(() => ({
    opacity: withTiming(checked ? 1 : 0, { duration: durations.fast }),
    transform: [{ scale: checked ? withSpring(1, { damping: 14, stiffness: 320 }) : withTiming(0.4) }],
  }));
  // Onde discrète autour de la case, seulement quand on vient de cocher.
  const wave = useSharedValue(1);
  const waveStyle = useAnimatedStyle(() => ({
    opacity: 0.45 * (1 - wave.get()),
    transform: [{ scale: 1 + wave.get() * 0.9 }],
  }));
  const shape = { width: size, height: size, borderRadius: radius.full };
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => {
        // Certains téléphones n'ont pas de vibreur : l'action continue sans retour tactile.
        if (!checked) {
          Haptics.selectionAsync().catch(() => undefined);
          wave.set(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: 420 })));
        }
        onToggle();
      }}
      style={({ pressed }) => [styles.target, pressed && styles.pressed]}>
      <Animated.View style={[shape, styles.fill, { backgroundColor: color }, waveStyle]} />
      <View style={[shape, styles.ring, { borderColor: ringColor }]} />
      <Animated.View style={[shape, styles.fill, { backgroundColor: color }, fill]}>
        <Icon name="check" size={size * 0.64} color={colors.onAccent} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  ring: { borderWidth: 1.75 },
  fill: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
});
