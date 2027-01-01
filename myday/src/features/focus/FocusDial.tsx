import { useEffect, useId, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { colors, fonts, radius } from '@/theme';

/** Dégradé du tracé et lueur, selon le mode. */
const TONES = {
  focus: { from: '#CBC1FF', to: '#6A4FE3', glow: '#7059DC' },
  break: { from: '#A9EBCB', to: '#2F9C74', glow: '#2F8F6C' },
  paused: { from: '#8B8E9B', to: '#565966', glow: '#4A4D5A' },
} as const;

export type DialTone = keyof typeof TONES;

interface FocusDialProps {
  size: number;
  /** Entre 0 et 1. */
  progress: number;
  tone: DialTone;
  /** La lueur respire doucement pendant que le temps passe. */
  alive?: boolean;
  children: ReactNode;
}

const STROKE = 10;
/** Au-delà de cet écart, le tracé glisse vers sa nouvelle place ; en dessous, il suit l'horloge. */
const JUMP = 0.02;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function FocusDial({ size, progress, tone, alive = false, children }: FocusDialProps) {
  const id = useId();
  const still = useReducedMotion();
  const palette = TONES[tone];
  const target = Math.min(1, Math.max(0, progress));
  const shown = useSharedValue(0);
  const breath = useSharedValue(0);
  const r = (size - STROKE) / 2 - 4;
  const length = 2 * Math.PI * r;
  const center = size / 2;
  const glow = size * 1.32;

  useEffect(() => {
    const far = Math.abs(target - shown.get()) > JUMP;
    shown.set(far ? withTiming(target, { duration: 650, easing: Easing.out(Easing.cubic) }) : target);
  }, [target, shown]);

  useEffect(() => {
    breath.set(
      alive && !still
        ? withRepeat(withTiming(1, { duration: 3800, easing: Easing.inOut(Easing.sin) }), -1, true)
        : withTiming(0, { duration: 500 }),
    );
  }, [alive, still, breath]);

  const arc = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - shown.get()),
    // Un tracé vide laisserait un point à midi, à cause du bout arrondi.
    strokeOpacity: shown.get() > 0.001 ? 1 : 0,
  }));
  const knob = useAnimatedStyle(() => ({
    opacity: shown.get() > 0.001 ? 1 : 0,
    transform: [{ rotate: `${shown.get() * 360}deg` }],
  }));
  const halo = useAnimatedStyle(() => ({
    opacity: 0.62 + breath.get() * 0.38,
    transform: [{ scale: 0.97 + breath.get() * 0.07 }],
  }));

  return (
    <View style={[styles.root, { width: size, height: size }]}>
      <Animated.View
        pointerEvents="none"
        renderToHardwareTextureAndroid
        style={[styles.halo, { width: glow, height: glow, left: (size - glow) / 2, top: (size - glow) / 2 }, halo]}
      >
        <Svg width={glow} height={glow}>
          <Defs>
            <RadialGradient id={`${id}-halo`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={palette.glow} stopOpacity={0.3} />
              <Stop offset="0.76" stopColor={palette.glow} stopOpacity={0.24} />
              <Stop offset="0.86" stopColor={palette.glow} stopOpacity={0.07} />
              <Stop offset="1" stopColor={palette.glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={glow} height={glow} fill={`url(#${id}-halo)`} />
        </Svg>
      </Animated.View>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`${id}-arc`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={palette.to} />
            <Stop offset="1" stopColor={palette.from} />
          </LinearGradient>
          <LinearGradient id={`${id}-face`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#1B1A26" />
            <Stop offset="1" stopColor="#111217" />
          </LinearGradient>
        </Defs>
        <Circle cx={center} cy={center} r={r} fill={`url(#${id}-face)`} stroke="#262735" strokeWidth={STROKE} />
        <Circle
          cx={center}
          cy={center}
          r={r - 17}
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity={0.13}
          strokeWidth={5}
          // Soixante repères, comme sur une montre.
          strokeDasharray={[1.5, (2 * Math.PI * (r - 17)) / 60 - 1.5]}
        />
        <AnimatedCircle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke={`url(#${id}-arc)`}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={[length, length]}
          animatedProps={arc}
          transform={`rotate(-90 ${center} ${center})`}
        />
      </Svg>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, knob]}>
        <View style={[styles.knob, { left: center - KNOB / 2, top: center - r - KNOB / 2, borderColor: palette.from }]} />
      </Animated.View>
      {children}
    </View>
  );
}

const KNOB = 18;

/** Taille des chiffres, pour que « 1:30:00 » tienne aussi dans le cadran. */
export const clockStyle = (size: number, text: string) => {
  const fontSize = Math.round(size * (text.length > 5 ? 0.158 : 0.205));
  return {
    fontFamily: fonts.titleMedium,
    fontSize,
    lineHeight: Math.round(fontSize * 1.2),
    letterSpacing: -fontSize * 0.035,
  };
};

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute' },
  knob: {
    position: 'absolute',
    width: KNOB,
    height: KNOB,
    borderRadius: radius.full,
    borderWidth: 4,
    backgroundColor: colors.onAccent,
  },
});
