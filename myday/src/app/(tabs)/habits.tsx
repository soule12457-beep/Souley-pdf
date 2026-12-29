import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { SectionTitle, TabScreen } from '@/components/Screen';
import { HabitCard } from '@/features/habits/HabitCard';
import { listHabits } from '@/features/habits/repository';
import { useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { colors, spacing } from '@/theme';
import { lastDays, WEEKDAY_INITIALS, weekdayIndex } from '@/utils/dates';

export default function HabitsScreen() {
  const router = useRouter();
  const today = useToday();
  const habits = useQuery(listHabits, today);
  const planned = habits?.filter((habit) => habit.scheduledToday) ?? [];
  const others = habits?.filter((habit) => !habit.scheduledToday) ?? [];
  const done = planned.filter((habit) => habit.doneToday).length;
  const addHabit = () => router.push('/habit-form');
  const subtitle =
    planned.length === 0 ? undefined
    : done === planned.length ? 'Toutes faites aujourd’hui, bravo !'
    : `${done} sur ${planned.length} aujourd’hui`;

  return (
    <TabScreen title="Habitudes" subtitle={subtitle} fab={{ label: 'Ajouter une habitude', onPress: addHabit }}>
      {habits?.length === 0 && (
        <EmptyState
          icon="repeat"
          title="Construis ta première habitude"
          message="Choisis quelque chose de simple, puis coche-le chaque jour."
          action={{ label: 'Créer une habitude', onPress: addHabit }}
        />
      )}
      {!!habits?.length && (
        <View style={styles.days} importantForAccessibility="no-hide-descendants" aria-hidden>
          {lastDays(today, 7).map((day) => (
            <View key={day} style={styles.day}>
              <AppText variant="caption" style={{ color: day === today ? colors.accent : colors.textFaint }}>
                {WEEKDAY_INITIALS[weekdayIndex(day)]}
              </AppText>
              <AppText variant="label" tabular style={{ color: day === today ? colors.accent : colors.textMuted }}>
                {Number(day.slice(8))}
              </AppText>
            </View>
          ))}
        </View>
      )}
      {planned.map((habit) => (
        <HabitCard key={habit.id} habit={habit} today={today} />
      ))}
      {others.length > 0 && <SectionTitle title="Pas prévues aujourd'hui" />}
      {others.map((habit) => (
        <HabitCard key={habit.id} habit={habit} today={today} />
      ))}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  days: {
    flexDirection: 'row',
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  day: { flex: 1, alignItems: 'center' },
});
