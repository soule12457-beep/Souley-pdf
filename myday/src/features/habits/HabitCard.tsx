import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import type { IconName } from '@/components/Button';
import { CheckButton } from '@/components/CheckButton';
import { useMutation } from '@/hooks/useData';
import { colors, radius, spacing } from '@/theme';
import { formatDayLong, lastDays, WEEKDAY_INITIALS, weekdayIndex, type DayKey } from '@/utils/dates';

import { setHabitDone, type HabitProgress } from './repository';
import { isScheduled } from './streak';

export function formatStreak(streak: number): string {
  if (streak === 0) return 'Pas encore de série';
  return streak === 1 ? '1 jour réussi' : `${streak} jours réussis à la suite`;
}

interface HabitCardProps {
  habit: HabitProgress;
  today: DayKey;
  /** Version courte pour l'accueil : sans les sept derniers jours. */
  compact?: boolean;
}

export function HabitCard({ habit, today, compact = false }: HabitCardProps) {
  const router = useRouter();
  const mutate = useMutation();
  const toggle = (day: DayKey) =>
    mutate((db) => setHabitDone(db, habit.id, day, !habit.doneDays.has(day)));

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Ouvre l'habitude pour la modifier"
          onPress={() => router.push({ pathname: '/habit-form', params: { id: habit.id } })}
          style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
          <View style={styles.icon}>
            <Ionicons name={habit.icon as IconName} size={22} color={habit.color} />
          </View>
          <View style={styles.text}>
            <AppText numberOfLines={2}>{habit.name}</AppText>
            <AppText variant="caption" muted>
              {formatStreak(habit.streak)}
            </AppText>
          </View>
        </Pressable>
        <CheckButton
          checked={habit.doneToday}
          color={habit.color}
          label={`${habit.name}, fait aujourd'hui`}
          onToggle={() => toggle(today)}
        />
      </View>
      {!compact && (
        <View style={styles.week}>
          {lastDays(today, 7).map((day) => {
            const done = habit.doneDays.has(day);
            const planned = isScheduled(habit.weekdays, day);
            return (
              <Pressable
                key={day}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: done }}
                accessibilityLabel={`${habit.name}, ${formatDayLong(day)}`}
                onPress={() => toggle(day)}
                style={styles.dayCell}>
                <AppText variant="caption" muted style={day === today && styles.todayText}>
                  {WEEKDAY_INITIALS[weekdayIndex(day)]}
                </AppText>
                <View
                  style={[
                    styles.day,
                    planned && styles.planned,
                    done && { backgroundColor: habit.color, borderColor: habit.color },
                  ]}>
                  {done && <Ionicons name="checkmark" size={16} color={colors.background} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, paddingLeft: spacing.lg, paddingRight: spacing.xs, paddingVertical: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center' },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 },
  pressed: { opacity: 0.6 },
  icon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.cardRaised,
  },
  text: { flex: 1 },
  week: { flexDirection: 'row', paddingRight: spacing.md, paddingTop: spacing.xs },
  dayCell: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 4 },
  todayText: { color: colors.accent, fontWeight: '700' },
  day: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    backgroundColor: colors.background,
  },
  planned: { borderWidth: 1.5, borderColor: colors.border },
});
