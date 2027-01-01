import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { useMutation } from '@/hooks/useData';
import { hapticTick } from '@/services/haptics';
import { colors, radius, spacing, tint } from '@/theme';
import { formatDayLong, plural, WEEKDAY_INITIALS, weekDays, type DayKey } from '@/utils/dates';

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
  return (day: DayKey) => {
    hapticTick();
    void mutate((db) => setHabitDone(db, habit.id, day, !habit.doneDays.has(day)));
  };
}

/** Une habitude et sa semaine, du lundi au dimanche. Les jours à venir ne se cochent pas encore. */
export function HabitCard({ habit, today }: HabitProps) {
  const router = useRouter();
  const toggle = useToggle(habit);
  return (
    <Card style={styles.root}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${habit.name}, série de ${formatStreak(habit.streak)}`}
        accessibilityHint="Ouvre le détail de l'habitude"
        onPress={() => router.push({ pathname: '/habit/[id]', params: { id: habit.id } })}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        <View style={[styles.icon, { backgroundColor: tint(habit.color, 0.15) }]}>
          <Icon name={habitIcon(habit.icon)} size={19} color={habit.color} />
        </View>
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
        {weekDays(today).map((day, index) => {
          const future = day > today;
          const done = habit.doneDays.has(day);
          const planned = isScheduled(habit.weekdays, day);
          return (
            <Pressable
              key={day}
              accessibilityRole="checkbox"
              aria-checked={done}
              disabled={future}
              accessibilityLabel={`${habit.name}, ${day === today ? "aujourd'hui" : formatDayLong(day)}`}
              onPress={() => toggle(day)}
              style={[styles.dayCell, future && styles.future]}
            >
              <AppText variant="caption" style={{ color: day === today ? colors.accent : colors.textFaint }}>
                {WEEKDAY_INITIALS[index]}
              </AppText>
              <View
                style={[
                  styles.day,
                  planned && styles.planned,
                  day === today && planned && !done && { borderColor: habit.color },
                  done && { backgroundColor: habit.color, borderColor: habit.color },
                ]}
              >
                {done && <Icon name="check" size={16} color={colors.onAccent} />}
              </View>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

/** Pastille de l'accueil : un appui suffit pour cocher l'habitude du jour. */
export function HabitBubble({ habit, today }: HabitProps) {
  const toggle = useToggle(habit);
  const done = habit.doneToday;
  return (
    <Pressable
      accessibilityRole="checkbox"
      aria-checked={done}
      accessibilityLabel={`${habit.name}, aujourd'hui`}
      onPress={() => toggle(today)}
      style={({ pressed }) => [styles.bubble, pressed && styles.pressed]}
    >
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
  root: { marginTop: spacing.md, paddingHorizontal: 0, paddingTop: spacing.sm, paddingBottom: spacing.sm },
  flex: { flex: 1 },
  header: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg },
  pressed: { opacity: 0.6 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  week: { flexDirection: 'row', paddingHorizontal: spacing.sm },
  dayCell: { flex: 1, minHeight: 62, alignItems: 'center', justifyContent: 'center', gap: 3 },
  future: { opacity: 0.45 },
  day: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.outline,
  },
  planned: { borderColor: colors.border, backgroundColor: colors.cardRaised },
  bubble: { width: 72, alignItems: 'center', gap: 6 },
  bubbleIcon: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  bubbleName: { textAlign: 'center', lineHeight: 16 },
});
