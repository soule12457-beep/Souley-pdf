import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { colors, radius } from '@/theme';

interface ProgressRingProps {
  size: number;
  /** Entre 0 et 1. */
  progress: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  children?: ReactNode;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function ProgressRing({
  size,
  progress,
  strokeWidth = 10,
  color = colors.accent,
  trackColor = colors.cardRaised,
  children,
}: ProgressRingProps) {
  const r = (size - strokeWidth) / 2;
  const length = 2 * Math.PI * r;
  const clamped = Math.min(1, Math.max(0, progress));
  const animated = useAnimatedProps(() => ({
    strokeDashoffset: withTiming(length * (1 - clamped), { duration: 450 }),
  }));
  const common = { cx: size / 2, cy: size / 2, r, strokeWidth, fill: 'none' } as const;
  return (
    <View style={[styles.ring, { width: size, height: size }]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle {...common} stroke={trackColor} />
        {clamped > 0 && (
          <AnimatedCircle
            {...common}
            stroke={color}
            strokeLinecap="round"
            strokeDasharray={[length, length]}
            animatedProps={animated}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}

/** Pourcentage arrondi, qui n'affiche 100 % que lorsque tout est vraiment fait. */
export function toPercent(done: number, total: number): number {
  if (total === 0) return 0;
  return done >= total ? 100 : Math.min(99, Math.round((done / total) * 100));
}

interface ProgressBarProps {
  progress: number;
  color?: string;
  height?: number;
}

export function ProgressBar({ progress, color = colors.accent, height = 4 }: ProgressBarProps) {
  const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  const animated = useAnimatedStyle(() => ({ width: withTiming(`${percent}%`, { duration: 300 }) }));
  return (
    <View style={[styles.track, { height }]}>
      <Animated.View style={[styles.fill, { backgroundColor: color }, animated]} />
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { alignItems: 'center', justifyContent: 'center' },
  track: { borderRadius: radius.full, backgroundColor: colors.pressed, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full },
});
