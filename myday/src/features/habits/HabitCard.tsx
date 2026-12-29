import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { useMutation } from '@/hooks/useData';
import { colors, gutter, radius, spacing, tint } from '@/theme';
import { formatDayLong, lastDays, plural, type DayKey } from '@/utils/dates';

import { habitIcon } from './icons';
import { setHabitDone, type HabitProgress } from './repository';
import { isScheduled } from './streak';

export const formatStreak = (streak: number) => plural(streak, 'jour');

interface HabitProps {
  habit: HabitProgress;
  today: DayKey;
}

function useToggle(habit: HabitProgress) {
  const mutate = useMutation();
  return (day: DayKey) => void mutate((db) => setHabitDone(db, habit.id, day, !habit.doneDays.has(day)));
}

/** Une habitude et ses sept derniers jours, alignés sous l'en-tête commun de l'écran. */
export function HabitCard({ habit, today }: HabitProps) {
  const router = useRouter();
  const toggle = useToggle(habit);
  return (
    <View style={styles.root}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${habit.name}, série de ${formatStreak(habit.streak)}`}
        accessibilityHint="Ouvre le détail de l'habitude"
        onPress={() => router.push({ pathname: '/habit/[id]', params: { id: habit.id } })}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}>
        <Icon name={habitIcon(habit.icon)} size={19} color={habit.color} />
        <AppText numberOfLines={1} style={styles.flex}>
          {habit.name}
        </AppText>
        {habit.streak > 0 && (
          <View style={styles.streak}>
            <Icon name="flame" size={15} color={colors.warning} />
            <AppText variant="label" muted tabular>
              {habit.streak}
            </AppText>
          </View>
        )}
        <Icon name="chevron-right" size={16} color={colors.textFaint} />
      </Pressable>
      <View style={styles.week}>
        {lastDays(today, 7).map((day) => {
          const done = habit.doneDays.has(day);
          const planned = isScheduled(habit.weekdays, day);
          return (
            <Pressable
              key={day}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: done }}
              accessibilityLabel={`${habit.name}, ${day === today ? "aujourd'hui" : formatDayLong(day)}`}
              onPress={() => toggle(day)}
              style={styles.dayCell}>
              <View
                style={[
                  styles.day,
                  planned && styles.planned,
                  day === today && planned && !done && { borderColor: habit.color },
                  done && { backgroundColor: habit.color, borderColor: habit.color },
                ]}>
                {done && <Icon name="check" size={16} color={colors.onAccent} />}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Pastille de l'accueil : un appui suffit pour cocher l'habitude du jour. */
export function HabitBubble({ habit, today }: HabitProps) {
  const toggle = useToggle(habit);
  const done = habit.doneToday;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={`${habit.name}, aujourd'hui`}
      onPress={() => toggle(today)}
      style={({ pressed }) => [styles.bubble, pressed && styles.pressed]}>
      <View style={[styles.bubbleIcon, { backgroundColor: done ? habit.color : tint(habit.color, 0.15) }]}>
        <Icon name={done ? 'check' : habitIcon(habit.icon)} size={24} color={done ? colors.onAccent : habit.color} />
      </View>
      <AppText variant="caption" muted numberOfLines={2} style={styles.bubbleName}>
        {habit.name}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { paddingBottom: spacing.md },
  flex: { flex: 1 },
  header: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: gutter },
  pressed: { opacity: 0.6 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  week: { flexDirection: 'row', paddingHorizontal: spacing.md },
  dayCell: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  day: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.card,
  },
  planned: { borderColor: colors.border, backgroundColor: colors.cardRaised },
  bubble: { width: 72, alignItems: 'center', gap: 6 },
  bubbleIcon: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  bubbleName: { textAlign: 'center', lineHeight: 16 },
});
