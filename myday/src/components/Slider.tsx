import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, radius, touchTarget } from '@/theme';

interface SliderProps {
  label: string;
  value: number;
  min?: number;
  max: number;
  step?: number;
  /** Valeur lue par les lecteurs d'écran, par exemple « 60 % ». */
  format: (value: number) => string;
  /** Pendant le glissement. */
  onChange: (value: number) => void;
  /** Doigt relevé : le moment d'enregistrer. */
  onCommit?: (value: number) => void;
  disabled?: boolean;
}

const THUMB = 20;

/** Curseur horizontal : glisser, toucher un endroit de la piste, ou régler avec un lecteur d'écran. */
export function Slider({
  label, value, min = 0, max, step = 1, format, onChange, onCommit, disabled = false,
}: SliderProps) {
  const [width, setWidth] = useState(0);
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  const at = (x: number) => clamp(min + Math.round(((x - THUMB / 2) / (width - THUMB)) * ((max - min) / step)) * step);
  const move = (x: number) => {
    if (width > THUMB) onChange(at(x));
  };
  const drop = (x: number) => {
    if (width <= THUMB) return;
    onChange(at(x));
    onCommit?.(at(x));
  };
  const nudge = (direction: number) => {
    const next = clamp(value + direction * Math.max(step, Math.round((max - min) / 20)));
    onChange(next);
    onCommit?.(next);
  };

  const pan = usePanGesture({
    enabled: !disabled,
    // Un mouvement vertical laisse défiler la page.
    activeOffsetX: [-6, 6],
    failOffsetY: [-12, 12],
    onUpdate: (event) => scheduleOnRN(move, event.x),
    onDeactivate: (event) => scheduleOnRN(drop, event.x),
  });
  const tap = useTapGesture({
    enabled: !disabled,
    onActivate: (event) => scheduleOnRN(drop, event.x),
  });
  const gesture = useSimultaneousGestures(pan, tap);
  const ratio = (clamp(value) - min) / (max - min);
  const left = ratio * Math.max(0, width - THUMB);

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value, text: format(value) }}
        accessibilityState={{ disabled }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => nudge(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={[styles.root, disabled && styles.disabled]}
      >
        <View style={styles.track} />
        <View style={[styles.fill, { width: left + THUMB / 2 }]} />
        <View style={[styles.thumb, { left }]} />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, height: touchTarget, justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  track: { height: 5, borderRadius: radius.full, backgroundColor: colors.pressed },
  fill: { position: 'absolute', height: 5, borderRadius: radius.full, backgroundColor: colors.accent },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: radius.full,
    borderWidth: 5,
    borderColor: colors.accent,
    backgroundColor: colors.background,
  },
});
