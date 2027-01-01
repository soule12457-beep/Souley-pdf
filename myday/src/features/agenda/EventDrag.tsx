import { useRouter } from 'expo-router';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  measure, scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedStyle, useFrameCallback, useScrollOffset,
  useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/AppText';
import { hapticTick } from '@/services/haptics';
import { colors, radius, spacing } from '@/theme';
import { addDays, formatDayMedium, type DayKey } from '@/utils/dates';

import { eventHref, formatEventTime } from './EventRow';
import { shiftTime, SNAP_MINUTES } from './layout';
import type { AgendaEvent, Move } from './repository';

/** Appui assez long pour ne gêner ni l'ouverture d'un événement, ni le défilement, ni le changement de semaine. */
const HOLD_MS = 320;
/** Près du bord, l'agenda défile pour atteindre les heures cachées, de plus en plus vite vers l'extérieur. */
const EDGE = 56;
const MAX_SCROLL_STEP = 7;

/**
 * Passe devant les voisins. Sur Android, changer `zIndex` pendant le geste replace la vue dans l'écran,
 * ce qui annule le toucher en cours : l'élévation, elle, ne change que l'ordre de dessin.
 */
export const IN_FRONT: ViewStyle = Platform.OS === 'android' ? { elevation: 8, shadowColor: 'transparent' } : { zIndex: 10 };

/** Enregistre le déplacement ; `false` si l'utilisateur y renonce. */
export type OnMove = (event: AgendaEvent, to: Move) => Promise<boolean>;

/** État partagé entre une grille horaire et les événements qu'on y déplace. */
export function useDragGrid() {
  const scroll = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useScrollOffset(scroll);
  /** Hauteur du doigt à l'écran pendant un déplacement, sinon -1. */
  const finger = useSharedValue(-1);
  /** Événement en cours de déplacement, à sa place provisoire. */
  const [preview, setPreview] = useState<AgendaEvent | null>(null);
  /** Jour d'où part cet événement : une série peut en avoir un dans chaque colonne. */
  const [origin, setOrigin] = useState<DayKey | null>(null);
  const moving = preview !== null;

  const edges = useFrameCallback(() => {
    const y = finger.get();
    const box = y < 0 ? null : measure(scroll);
    if (!box) return;
    const above = box.pageY + EDGE - y;
    const below = y - (box.pageY + box.height - EDGE);
    const depth = Math.min(1, Math.max(above, below, 0) / EDGE);
    const step = (above > below ? -1 : 1) * depth * MAX_SCROLL_STEP;
    if (depth > 0) scrollTo(scroll, 0, Math.max(0, scrollY.get() + step), false);
  }, false);
  useEffect(() => edges.setActive(moving), [edges, moving]);

  return { scroll, scrollY, finger, preview, setPreview, origin, setOrigin };
}

type DragGrid = ReturnType<typeof useDragGrid>;

interface DraggableEventProps {
  event: AgendaEvent;
  grid: DragGrid;
  hourHeight: number;
  /** Jours affichés côte à côte et largeur de chacun ; un seul jour ne se déplace qu'en hauteur. */
  days: DayKey[];
  dayWidth: number;
  onMove: OnMove;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** Événement à toucher pour l'ouvrir, ou à maintenir puis glisser pour changer son heure ou son jour. */
export function DraggableEvent({
  event, grid, hourHeight, days, dayWidth, onMove, style, children,
}: DraggableEventProps) {
  const router = useRouter();
  const { scrollY, finger, setPreview, setOrigin } = grid;
  const lifted = useSharedValue(false);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const scrollStart = useSharedValue(0);
  const index = days.indexOf(event.day);
  const lastIndex = days.length - 1;
  /** Un appui qui a déplacé l'événement ne doit pas aussi l'ouvrir. */
  const dragged = useRef(false);

  const placeAt = (steps: number, columns: number): AgendaEvent => ({
    ...event,
    ...shiftTime(event.start_time!, event.end_time, steps * SNAP_MINUTES),
    day: addDays(event.day, columns),
  });
  const show = (steps: number, columns: number) => {
    setPreview(placeAt(steps, columns));
    hapticTick();
  };
  const open = () => router.push(eventHref(event));
  const press = () => {
    if (!dragged.current) open();
    dragged.current = false;
  };
  const back = () => {
    x.set(withSpring(0));
    y.set(withSpring(0));
  };
  const lift = () => {
    dragged.current = true;
    setOrigin(event.day);
  };
  const release = () => {
    // L'appui simple, s'il arrive, suit immédiatement le geste.
    setTimeout(() => {
      dragged.current = false;
    }, 50);
    setPreview(null);
  };
  const cancel = () => {
    release();
    back();
  };
  const drop = (steps: number, columns: number, still: boolean) => {
    release();
    const to = placeAt(steps, columns);
    if (to.day === event.day && to.start_time === event.start_time) {
      back();
      // Un appui un peu long, sans bouger, ouvre l'événement comme un appui court.
      if (still) open();
      return;
    }
    void onMove(event, { day: to.day, start_time: to.start_time! }).then((moved) => {
      // Une fois enregistré, l'événement est redessiné à sa nouvelle place.
      if (!moved) back();
      else setTimeout(back, 500);
    });
  };

  // Nouvelle place reçue : le décalage du doigt n'a plus lieu d'être.
  useLayoutEffect(() => {
    x.set(0);
    y.set(0);
  }, [event.day, event.start_time, x, y]);

  const stepHeight = (hourHeight * SNAP_MINUTES) / 60;
  const travel = (width: number, height: number) => {
    'worklet';
    const columns = dayWidth > 0 ? Math.round(width / dayWidth) : 0;
    return {
      steps: Math.round(height / stepHeight),
      columns: Math.min(lastIndex - index, Math.max(-index, columns)),
    };
  };

  const pan = usePanGesture({
    activateAfterLongPress: HOLD_MS,
    maxPointers: 1,
    onActivate: (touch) => {
      scrollStart.set(scrollY.get());
      x.set(0);
      y.set(0);
      finger.set(touch.absoluteY);
      lifted.set(true);
      scheduleOnRN(lift);
    },
    onUpdate: (touch) => {
      x.set(dayWidth > 0 ? touch.translationX : 0);
      y.set(touch.translationY);
      finger.set(touch.absoluteY);
    },
    onDeactivate: (touch) => {
      if (!lifted.get()) return;
      const height = y.get() + scrollY.get() - scrollStart.get();
      const { steps, columns } = travel(x.get(), height);
      finger.set(-1);
      lifted.set(false);
      // Le défilement automatique fait partie du déplacement : on le garde en relâchant.
      y.set(height);
      if (touch.canceled) {
        scheduleOnRN(cancel);
        return;
      }
      const still = Math.abs(touch.translationX) < 8 && Math.abs(height) < 8;
      if (steps !== 0 || columns !== 0) {
        x.set(withTiming(columns * dayWidth, { duration: 120 }));
        y.set(withTiming(steps * stepHeight, { duration: 120 }));
      }
      scheduleOnRN(drop, steps, columns, still);
    },
  });

  // Les valeurs animées sont lues ici même : Reanimated ne suit pas celles lues dans une autre fonction.
  useAnimatedReaction(
    () => {
      const { steps, columns } = travel(x.get(), y.get() + scrollY.get() - scrollStart.get());
      if (!lifted.get()) return null;
      // Un seul nombre par position : la réaction ne se déclenche qu'en changeant de case.
      return steps * 100 + columns;
    },
    (code, previous) => {
      if (code === null || code === previous) return;
      const steps = Math.round(code / 100);
      scheduleOnRN(show, steps, code - steps * 100);
    },
  );

  const animated = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() },
      { translateY: y.get() + (lifted.get() ? scrollY.get() - scrollStart.get() : 0) },
      { scale: withTiming(lifted.get() ? 1.03 : 1, { duration: 120 }) },
    ],
    opacity: withTiming(lifted.get() ? 0.85 : 1, { duration: 120 }),
  }));
  const isMoving = grid.preview?.id === event.id && grid.origin === event.day;

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.slot, style, isMoving && IN_FRONT, animated]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${event.title}, ${formatEventTime(event)}`}
          accessibilityHint="Touche pour ouvrir. Maintiens puis glisse pour déplacer."
          onPress={press}
          style={({ pressed }) => [styles.press, pressed && styles.pressed]}
        >
          {children}
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

/** Date et horaire que prendrait l'événement si on le relâchait maintenant. */
export function DragPreview({ event, today }: { event: AgendaEvent | null; today: DayKey }) {
  if (!event) return null;
  return (
    <View pointerEvents="none" style={styles.previewArea}>
      <View style={styles.preview}>
        <AppText variant="label" tabular numberOfLines={1}>
          {`${formatDayMedium(event.day, today)} · ${formatEventTime(event)}`}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { position: 'absolute' },
  press: { flex: 1 },
  pressed: { opacity: 0.7 },
  previewArea: { position: 'absolute', top: spacing.sm, left: 0, right: 0, alignItems: 'center', zIndex: 20 },
  preview: {
    paddingHorizontal: 14,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.cardRaised,
  },
});
