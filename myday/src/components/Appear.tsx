import { useEffect } from 'react';
import type { ViewProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { durations } from '@/theme';

/**
 * Fait apparaître un bloc en fondu, ou en le faisant monter de `slide` points.
 * À préférer à `entering` quand le contenu peut grandir en s'affichant : sur Android, `entering`
 * fige la hauteur de départ et ce qui dépasse ne réagit plus au toucher.
 */
export function Appear({ slide = 0, style, ...props }: ViewProps & { slide?: number }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withTiming(1, { duration: durations.normal }));
  }, [progress]);
  const animated = useAnimatedStyle(() =>
    slide > 0 ? { transform: [{ translateY: (1 - progress.get()) * slide }] } : { opacity: progress.get() },
  );
  return <Animated.View {...props} style={[style, animated]} />;
}
