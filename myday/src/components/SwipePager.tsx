import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

interface SwipePagerProps {
  onPrevious: () => void;
  onNext: () => void;
  children: ReactNode;
  /** Occupe toute la hauteur disponible. */
  fill?: boolean;
}

const THRESHOLD = 56;

/** Glisser à gauche ou à droite passe à la période suivante ou précédente. Les appuis simples restent intacts. */
export function SwipePager({ onPrevious, onNext, children, fill = false }: SwipePagerProps) {
  const offset = useSharedValue(0);
  const pan = usePanGesture({
    activeOffsetX: [-18, 18],
    failOffsetY: [-14, 14],
    onUpdate: (event) => {
      offset.set(event.translationX * 0.35);
    },
    onDeactivate: (event) => {
      const moved = event.translationX;
      if (Math.abs(moved) > THRESHOLD) {
        // Le nouveau contenu arrive du côté vers lequel on avance.
        offset.set(moved < 0 ? 36 : -36);
        offset.set(withTiming(0, { duration: 220 }));
        scheduleOnRN(moved < 0 ? onNext : onPrevious);
      } else {
        offset.set(withSpring(0));
      }
    },
  });
  const animated = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));
  return (
    <View style={[styles.clip, fill && styles.fill]}>
      <GestureDetector gesture={pan}>
        <Animated.View style={[fill && styles.fill, animated]}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({ clip: { overflow: 'hidden' }, fill: { flex: 1 } });
