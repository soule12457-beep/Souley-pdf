import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { colors, radius } from '@/theme';

interface ProgressRingProps {
  size: number;
  /** Entre 0 et 1. */
  progress: number;
  strokeWidth?: number;
  children?: ReactNode;
}

export function ProgressRing({ size, progress, strokeWidth = 10, children }: ProgressRingProps) {
  const r = (size - strokeWidth) / 2;
  const length = 2 * Math.PI * r;
  const clamped = Math.min(1, Math.max(0, progress));
  const common = { cx: size / 2, cy: size / 2, r, strokeWidth, fill: 'none' } as const;
  return (
    <View style={[styles.ring, { width: size, height: size }]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle {...common} stroke={colors.cardRaised} />
        {clamped > 0 && (
          <Circle
            {...common}
            stroke={colors.accent}
            strokeLinecap="round"
            strokeDasharray={[length, length]}
            strokeDashoffset={length * (1 - clamped)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}

export function ProgressBar({ progress, color = colors.accent }: { progress: number; color?: string }) {
  const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  const animated = useAnimatedStyle(() => ({ width: withTiming(`${percent}%`, { duration: 250 }) }));
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, { backgroundColor: color }, animated]} />
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: radius.full, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full },
});
