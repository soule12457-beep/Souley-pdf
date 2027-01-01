import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { AppText } from '@/components/AppText';
import { FAB_SPACE } from '@/components/Fab';
import type { Task } from '@/features/tasks/repository';
import { useMinute } from '@/hooks/useToday';
import { colors, eventTone, radius, spacing } from '@/theme';
import { formatDayLong, fromMinutes, toMinutes, WEEKDAY_INITIALS, type DayKey } from '@/utils/dates';

import { DragPreview, DraggableEvent, IN_FRONT, useDragGrid, type OnMove } from './EventDrag';
import { eventHref, formatEventTime } from './EventRow';
import { layoutDay, taskEnd } from './layout';
import type { AgendaEvent } from './repository';

const HOUR_HEIGHT = 50;
const LABEL_WIDTH = 34;
const LINE_HEIGHT = 13;
const TOP = 8;
/** Éléments sans heure montrés par jour ; les autres se lisent dans la vue Jour. */
const MAX_UNTIMED = 2;
const HOURS = Array.from({ length: 24 }, (_, index) => index);

interface WeekTimelineProps {
  days: DayKey[];
  today: DayKey;
  events: AgendaEvent[];
  tasks: Task[];
  /** Ouvre la journée en détail. */
  onOpenDay: (day: DayKey) => void;
  onMove: OnMove;
}

/** Élément affiché, ce qui lui est propre déjà résolu. */
interface Item {
  key: string;
  title: string;
  label: string;
  start_time: string | null;
  end_time: string | null;
  /** Absent pour une tâche. */
  event: AgendaEvent | null;
  done: boolean;
  open: () => void;
}

/** Sept jours côte à côte, heure par heure. Toucher une heure libre crée un événement, toucher un jour l'ouvre, maintenir un événement le déplace. */
export function WeekTimeline({ days, today, events, tasks, onOpenDay, onMove }: WeekTimelineProps) {
  const router = useRouter();
  const grid = useDragGrid();
  const { scroll } = grid;
  const [dayWidth, setDayWidth] = useState(0);
  const now = toMinutes(useMinute());
  const columns = days.map((day) => {
    const items: Item[] = [
      ...events
        .filter((event) => event.day === day)
        .map((event) => ({
          key: `event-${event.id}`,
          title: event.title,
          label: `${event.title}, ${formatEventTime(event)}`,
          start_time: event.start_time,
          end_time: event.end_time,
          event,
          done: false,
          open: () => router.push(eventHref(event)),
        })),
      ...tasks
        .filter((task) => task.due_date === day)
        .map((task) => ({
          key: `task-${task.id}`,
          title: task.title,
          label: `${task.title}, tâche${task.due_time ? ` à ${task.due_time}` : ' sans heure'}`,
          start_time: task.due_time,
          end_time: taskEnd(task),
          event: null,
          done: task.completed_at !== null,
          open: () => router.push({ pathname: '/task-form', params: { id: task.id } }),
        })),
    ];
    return { day, slots: layoutDay(items), untimed: items.filter((item) => !item.start_time) };
  });
  const hasUntimed = columns.some((column) => column.untimed.length > 0);

  // Position de départ seulement : changer de semaine garde la même plage horaire à l'écran.
  const initialTop = useRef(days.includes(today) ? Math.min(now, 21 * 60) - 120 : 7.5 * 60);
  useEffect(() => {
    scroll.current?.scrollTo({ y: Math.max(0, (initialTop.current / 60) * HOUR_HEIGHT), animated: false });
  }, [scroll]);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        {columns.map(({ day, untimed }, index) => (
          <View key={day} style={styles.headerCell}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Ouvrir ${formatDayLong(day)}`}
              onPress={() => onOpenDay(day)}
              style={({ pressed }) => [styles.dayButton, pressed && styles.pressed]}
            >
              <AppText variant="caption" style={{ color: day === today ? colors.accent : colors.textFaint }}>
                {WEEKDAY_INITIALS[index]}
              </AppText>
              <View style={[styles.day, day === today && styles.today]}>
                <AppText
                  variant="heading"
                  tabular
                  maxFontSizeMultiplier={1.1}
                  style={{ color: day === today ? colors.onAccent : colors.text }}
                >
                  {Number(day.slice(8))}
                </AppText>
              </View>
            </Pressable>
            {hasUntimed && (
              <View style={styles.untimed}>
                {untimed.slice(0, MAX_UNTIMED).map((item) => (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    hitSlop={{ top: 2, bottom: 2 }}
                    onPress={item.open}
                    style={[styles.chip, item.event ? eventFill(item.event) : styles.taskFill]}
                  >
                    <Title item={item} lines={1} />
                  </Pressable>
                ))}
                {untimed.length > MAX_UNTIMED && (
                  <AppText style={styles.more} maxFontSizeMultiplier={1.1}>
                    +{untimed.length - MAX_UNTIMED}
                  </AppText>
                )}
              </View>
            )}
          </View>
        ))}
      </View>
      <View style={styles.root}>
        <Animated.ScrollView ref={scroll} showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <View style={styles.grid}>
            {HOURS.map((hour) => (
              <View key={hour} style={styles.hour}>
                <AppText tabular maxFontSizeMultiplier={1.1} style={styles.hourLabel}>
                  {hour} h
                </AppText>
                <View style={styles.hourLine} />
              </View>
            ))}
            <View
              style={styles.columns}
              onLayout={({ nativeEvent }) => setDayWidth(nativeEvent.layout.width / days.length)}
            >
              {columns.map(({ day, slots }) => (
                <View
                  key={day}
                  collapsable={false}
                  style={[
                    styles.column,
                    day === today && styles.todayColumn,
                    // L'événement déplacé passe devant les autres jours.
                    grid.origin === day && IN_FRONT,
                  ]}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Ajouter un événement ${formatDayLong(day)}`}
                    onPress={({ nativeEvent }) => {
                      // Le navigateur de l'aperçu web nomme autrement la position du doigt.
                      const { locationY, offsetY } = nativeEvent as typeof nativeEvent & { offsetY?: number };
                      const hour = Math.floor((locationY ?? offsetY) / HOUR_HEIGHT);
                      router.push({
                        pathname: '/event-form',
                        // Un lecteur d'écran appuie sans position : l'heure reste alors à choisir.
                        params: { day, ...(hour >= 0 && hour < 24 ? { time: fromMinutes(hour * 60) } : {}) },
                      });
                    }}
                    style={StyleSheet.absoluteFill}
                  />
                  {slots.map(({ item, start, end, column, columns: count }) => {
                    const height = ((end - start) / 60) * HOUR_HEIGHT - 2;
                    const place = {
                      top: (start / 60) * HOUR_HEIGHT + 1,
                      height,
                      left: `${(column / count) * 100}%`,
                      width: `${100 / count}%`,
                    } as const;
                    const title = <Title item={item} lines={Math.max(1, Math.floor((height - 6) / LINE_HEIGHT))} />;
                    return item.event ? (
                      <DraggableEvent
                        key={item.key}
                        event={item.event}
                        grid={grid}
                        hourHeight={HOUR_HEIGHT}
                        days={days}
                        dayWidth={dayWidth}
                        onMove={onMove}
                        style={[styles.slot, eventFill(item.event), place]}
                      >
                        {title}
                      </DraggableEvent>
                    ) : (
                      <Pressable
                        key={item.key}
                        accessibilityRole="button"
                        accessibilityLabel={item.label}
                        onPress={item.open}
                        style={({ pressed }) => [styles.slot, styles.taskFill, place, pressed && styles.pressed]}
                      >
                        {title}
                      </Pressable>
                    );
                  })}
                  {day === today && (
                    <View pointerEvents="none" style={[styles.now, { top: (now / 60) * HOUR_HEIGHT }]}>
                      <View style={styles.nowDot} />
                    </View>
                  )}
                </View>
              ))}
            </View>
          </View>
        </Animated.ScrollView>
        <DragPreview event={grid.preview} today={today} />
      </View>
    </View>
  );
}

const eventFill = ({ tone }: AgendaEvent) => ({
  backgroundColor: eventTone(tone).fill,
  borderLeftColor: eventTone(tone).main,
});

function Title({ item, lines }: { item: Item; lines: number }) {
  return (
    <AppText numberOfLines={lines} maxFontSizeMultiplier={1.1} style={[styles.title, item.done && styles.done]}>
      {item.title}
    </AppText>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    paddingLeft: LABEL_WIDTH,
    paddingRight: spacing.sm,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  headerCell: { flex: 1, minWidth: 0 },
  dayButton: { minHeight: 52, alignItems: 'center', gap: 2 },
  day: { width: 32, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  today: { backgroundColor: colors.accentFill },
  pressed: { opacity: 0.6 },
  untimed: { gap: 2, paddingHorizontal: 1, paddingTop: 2 },
  chip: { minHeight: 19, justifyContent: 'center', paddingHorizontal: 3, borderRadius: 5, overflow: 'hidden' },
  more: { fontSize: 10.5, lineHeight: LINE_HEIGHT, textAlign: 'center', color: colors.textFaint },
  content: { paddingTop: TOP, paddingBottom: FAB_SPACE },
  grid: { height: 24 * HOUR_HEIGHT },
  hour: { height: HOUR_HEIGHT, flexDirection: 'row' },
  hourLabel: {
    width: LABEL_WIDTH,
    marginTop: -7,
    paddingRight: 5,
    textAlign: 'right',
    fontSize: 10.5,
    lineHeight: 14,
    color: colors.textFaint,
  },
  hourLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  columns: { ...StyleSheet.absoluteFill, left: LABEL_WIDTH, right: spacing.sm, flexDirection: 'row' },
  column: { flex: 1, minWidth: 0, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border },
  todayColumn: { backgroundColor: 'rgba(168, 152, 250, 0.05)' },
  slot: {
    position: 'absolute',
    paddingHorizontal: 3,
    paddingVertical: 2,
    borderLeftWidth: 2,
    borderLeftColor: colors.borderStrong,
    borderRadius: 5,
    overflow: 'hidden',
  },
  taskFill: { backgroundColor: colors.cardRaised },
  title: { fontSize: 10.5, lineHeight: LINE_HEIGHT, color: colors.text },
  done: { color: colors.textFaint, textDecorationLine: 'line-through' },
  now: { position: 'absolute', left: 0, right: 0, height: 1.5, backgroundColor: colors.accent },
  nowDot: {
    width: 7,
    height: 7,
    marginTop: -2.75,
    marginLeft: -3.5,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
});
