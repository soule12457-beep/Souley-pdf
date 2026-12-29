import { useRouter } from 'expo-router';
import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { FAB_SPACE } from '@/components/Fab';
import { Icon } from '@/components/Icon';
import type { Task } from '@/features/tasks/repository';
import { useMinute } from '@/hooks/useToday';
import { colors, radius, spacing, tint } from '@/theme';
import { fromMinutes, toMinutes, type DayKey } from '@/utils/dates';

import { eventHref, formatEventTime } from './EventRow';
import { layoutDay } from './layout';
import type { AgendaEvent } from './repository';

const HOUR_HEIGHT = 60;
const LABEL_WIDTH = 56;
const TOP = 10;
const HOURS = Array.from({ length: 24 }, (_, index) => index);

type Item = ({ kind: 'event' } & AgendaEvent) | ({ kind: 'task'; start_time: string | null; end_time: null } & Task);

interface DayTimelineProps {
  day: DayKey;
  today: DayKey;
  events: AgendaEvent[];
  tasks: Task[];
}

/** Journée heure par heure. Toucher une heure libre crée un événement à ce moment. */
export function DayTimeline({ day, today, events, tasks }: DayTimelineProps) {
  const router = useRouter();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const now = toMinutes(useMinute());
  const items: Item[] = [
    ...events.map((event) => ({ kind: 'event' as const, ...event })),
    ...tasks.map((task) => ({ kind: 'task' as const, ...task, start_time: task.due_time, end_time: null })),
  ];
  const slots = layoutDay(items);
  const untimed = items.filter((item) => !item.start_time);

  // À l'ouverture d'un jour, on montre le moment présent, ou le premier élément prévu.
  const firstStart = slots[0]?.start ?? 8 * 60;
  const target = day === today ? Math.min(now, 21 * 60) - 90 : firstStart - 30;
  const initialTarget = useRef(target);
  useEffect(() => {
    initialTarget.current = target;
  });
  useEffect(() => {
    scroll.current?.scrollTo({ y: Math.max(0, (initialTarget.current / 60) * HOUR_HEIGHT), animated: false });
  }, [day]);

  return (
    <View style={styles.root}>
      {untimed.length > 0 && (
        <View style={styles.untimedArea}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.untimed}>
            {untimed.map((item) => (
              <Pressable
                key={`${item.kind}-${item.id}`}
                accessibilityRole="button"
                accessibilityLabel={`${item.title}, sans heure`}
                onPress={() => router.push(item.kind === 'event' ? eventHref(item) : taskHref(item))}
                style={[styles.untimedItem, item.kind === 'event' && { backgroundColor: tint(item.color, 0.2) }]}>
                {item.kind === 'task' && <TaskIcon task={item} />}
                <AppText variant="caption" numberOfLines={1} style={isDone(item) && styles.done}>
                  {item.title}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
      <ScrollView ref={scroll} contentContainerStyle={styles.content}>
        {HOURS.map((hour) => (
          <Pressable
            key={hour}
            accessibilityRole="button"
            accessibilityLabel={`Ajouter un événement à ${fromMinutes(hour * 60)}`}
            onPress={() => router.push({ pathname: '/event-form', params: { day, time: fromMinutes(hour * 60) } })}
            style={({ pressed }) => [styles.hour, pressed && styles.hourPressed]}>
            <AppText variant="caption" tabular style={styles.hourLabel}>
              {fromMinutes(hour * 60)}
            </AppText>
            <View style={styles.hourLine} />
          </Pressable>
        ))}
        <View pointerEvents="box-none" style={styles.slots}>
          {slots.map(({ item, start, end, column, columns }) => {
            const color = item.kind === 'event' ? item.color : colors.textMuted;
            const height = ((end - start) / 60) * HOUR_HEIGHT - 2;
            const compact = height < 44;
            return (
              <Pressable
                key={`${item.kind}-${item.id}`}
                accessibilityRole="button"
                accessibilityLabel={`${item.title}, ${item.kind === 'event' ? formatEventTime(item) : item.start_time}`}
                onPress={() => router.push(item.kind === 'event' ? eventHref(item) : taskHref(item))}
                style={({ pressed }) => [
                  styles.slot,
                  compact && styles.slotCompact,
                  {
                    top: (start / 60) * HOUR_HEIGHT + 1,
                    height,
                    left: `${(column / columns) * 100}%`,
                    width: `${100 / columns}%`,
                  },
                  pressed && styles.slotPressed,
                ]}>
                <View style={[styles.slotFill, item.kind === 'event' ? { backgroundColor: tint(color, 0.22) } : styles.taskFill]} />
                {item.kind === 'event' ? (
                  <View style={[styles.slotBar, { backgroundColor: color }]} />
                ) : (
                  <TaskIcon task={item} />
                )}
                <View style={styles.slotText}>
                  <AppText variant="label" numberOfLines={compact ? 1 : 2} style={isDone(item) && styles.done}>
                    {item.title}
                  </AppText>
                  {!compact && (
                    <AppText variant="caption" muted tabular numberOfLines={1}>
                      {item.kind === 'event'
                        ? [formatEventTime(item), item.location].filter(Boolean).join(' · ')
                        : item.start_time}
                    </AppText>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
        {day === today && (
          <View pointerEvents="none" style={[styles.now, { top: TOP + (now / 60) * HOUR_HEIGHT - 4 }]}>
            <View style={styles.nowDot} />
            <View style={styles.nowLine} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const taskHref = (task: Task) => ({ pathname: '/task-form', params: { id: task.id } }) as const;
const isDone = (item: Item) => item.kind === 'task' && item.completed_at !== null;

function TaskIcon({ task }: { task: Task }) {
  const done = task.completed_at !== null;
  return <Icon name={done ? 'circle-check' : 'circle'} size={15} color={done ? colors.accent : colors.textMuted} />;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  untimedArea: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  untimed: { gap: 6, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  untimedItem: {
    minHeight: 34,
    maxWidth: 220,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: colors.cardRaised,
  },
  content: { paddingTop: TOP, paddingBottom: FAB_SPACE },
  hour: { height: HOUR_HEIGHT, flexDirection: 'row' },
  hourPressed: { backgroundColor: colors.card },
  hourLabel: { width: LABEL_WIDTH, marginTop: -9, paddingRight: 10, textAlign: 'right', color: colors.textFaint },
  hourLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  slots: { position: 'absolute', top: TOP, bottom: 0, left: LABEL_WIDTH, right: spacing.lg },
  slot: { position: 'absolute', flexDirection: 'row', gap: spacing.sm, paddingVertical: 7, paddingLeft: 7, paddingRight: spacing.sm },
  slotCompact: { alignItems: 'center', paddingVertical: 0 },
  slotPressed: { opacity: 0.7 },
  slotFill: { ...StyleSheet.absoluteFill, right: 3, borderRadius: 10 },
  taskFill: { backgroundColor: colors.cardRaised },
  slotBar: { alignSelf: 'stretch', width: 3, borderRadius: radius.full },
  slotText: { flex: 1 },
  done: { color: colors.textFaint, textDecorationLine: 'line-through' },
  now: { position: 'absolute', left: LABEL_WIDTH - 4, right: 0, flexDirection: 'row', alignItems: 'center' },
  nowDot: { width: 8, height: 8, borderRadius: radius.full, backgroundColor: colors.accent },
  nowLine: { flex: 1, height: 1.5, backgroundColor: colors.accent },
});
