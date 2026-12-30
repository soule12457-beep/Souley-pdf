import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { MonthGrid } from '@/components/MonthGrid';
import { NotFound } from '@/components/NotFound';
import { StackScreen } from '@/components/Screen';
import { habitIcon } from '@/features/habits/icons';
import { getHabit, listHabitDays, setHabitDone, type Habit } from '@/features/habits/repository';
import { computeBestStreak, computeStreak, isScheduled } from '@/features/habits/streak';
import { useMutation, useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { colors, gutter, radius, spacing, tint } from '@/theme';
import { lastDays, monthOf, WEEKDAY_NAMES, type DayKey } from '@/utils/dates';

const RATE_DAYS = 30;

function describeDays(weekdays: string): string {
  if (weekdays === '1111111') return 'Tous les jours';
  if (weekdays === '1111100') return 'Du lundi au vendredi';
  if (weekdays === '0000011') return 'Le week-end';
  return WEEKDAY_NAMES.filter((_, index) => weekdays[index] === '1')
    .map((name) => name.slice(0, 3).toLowerCase())
    .join(', ');
}

export default function HabitScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const habit = useQuery(getHabit, id);
  const days = useQuery(listHabitDays, id);
  if (habit === undefined || !days) return null;
  if (habit === null) return <NotFound />;
  return <HabitDetail habit={habit} days={days} />;
}

function HabitDetail({ habit, days }: { habit: Habit; days: DayKey[] }) {
  const router = useRouter();
  const mutate = useMutation();
  const today = useToday();
  const [month, setMonth] = useState(monthOf(today));
  const doneDays = new Set(days);
  const doneToday = doneDays.has(today);
  const planned = lastDays(today, RATE_DAYS).filter(
    (day) => isScheduled(habit.weekdays, day) && (day >= habit.start_day || doneDays.has(day)),
  );
  const rate = planned.length === 0 ? 0 : planned.filter((day) => doneDays.has(day)).length / planned.length;
  const toggle = (day: DayKey) => void mutate((db) => setHabitDone(db, habit.id, day, !doneDays.has(day)));

  return (
    <StackScreen>
      <Stack.Screen
        options={{
          title: '',
          headerRight: () => (
            <IconButton
              icon="pencil"
              size={19}
              label="Modifier l'habitude"
              onPress={() => router.push({ pathname: '/habit-form', params: { id: habit.id } })}
            />
          ),
        }}
      />
      <View style={styles.header}>
        <View style={[styles.icon, { backgroundColor: tint(habit.color, 0.16) }]}>
          <Icon name={habitIcon(habit.icon)} size={26} color={habit.color} />
        </View>
        <View style={styles.flex}>
          <AppText variant="title" accessibilityRole="header">
            {habit.name}
          </AppText>
          <AppText variant="label" muted>
            {[describeDays(habit.weekdays), habit.reminder_time && `rappel à ${habit.reminder_time}`]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        </View>
      </View>
      <View style={styles.figures}>
        <Figure value={String(computeStreak(habit.weekdays, doneDays, today))} label="Série en cours" />
        <Figure value={String(computeBestStreak(habit.weekdays, doneDays, today))} label="Meilleure série" />
        <Figure value={`${Math.round(rate * 100)} %`} label={`Sur ${RATE_DAYS} jours`} />
      </View>
      <Button
        variant={doneToday ? 'secondary' : 'primary'}
        icon={doneToday ? 'rotate-ccw' : 'check'}
        label={doneToday ? "Annuler pour aujourd'hui" : "Fait aujourd'hui"}
        onPress={() => toggle(today)}
        style={styles.button}
      />
      <Card style={styles.calendar}>
        <MonthGrid
          month={month}
          today={today}
          filled={doneDays}
          fillColor={habit.color}
          lastDay={today}
          onChangeMonth={setMonth}
          onSelect={toggle}
        />
        <AppText variant="caption" muted style={styles.hint}>
          Touche un jour pour corriger ton historique.
        </AppText>
      </Card>
    </StackScreen>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.figure} accessible accessibilityLabel={`${label} : ${value}`}>
      <AppText variant="figure" tabular>
        {value}
      </AppText>
      <AppText variant="caption" muted>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: gutter,
    paddingTop: spacing.sm,
  },
  icon: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  figures: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.xl },
  figure: {
    flex: 1,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.card,
  },
  button: { marginHorizontal: spacing.lg },
  calendar: { marginTop: spacing.xl, padding: spacing.sm },
  hint: { paddingVertical: spacing.sm, textAlign: 'center' },
});
