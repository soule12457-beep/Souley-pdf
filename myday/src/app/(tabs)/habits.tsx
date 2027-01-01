import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { EmptyState } from '@/components/EmptyState';
import { HeroSurface } from '@/components/HeroSurface';
import { ProgressRing } from '@/components/Progress';
import { SectionTitle, TabScreen } from '@/components/Screen';
import { Loading } from '@/components/Loading';
import { HabitCard } from '@/features/habits/HabitCard';
import { listHabits } from '@/features/habits/repository';
import { useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { spacing } from '@/theme';
import { plural } from '@/utils/dates';

export default function HabitsScreen() {
  const router = useRouter();
  const today = useToday();
  const habits = useQuery(listHabits, today);
  const planned = habits?.filter((habit) => habit.scheduledToday) ?? [];
  const others = habits?.filter((habit) => !habit.scheduledToday) ?? [];
  const done = planned.filter((habit) => habit.doneToday).length;
  const addHabit = () => router.push('/habit-form');
  const bestStreak = Math.max(0, ...(habits ?? []).map((habit) => habit.streak));

  return (
    <TabScreen title="Habitudes" fab={{ label: 'Ajouter une habitude', onPress: addHabit }}>
      {!habits && <Loading />}
      {habits?.length === 0 && (
        <EmptyState
          icon="repeat"
          title="Construis ta première habitude"
          message="Choisis quelque chose de simple, puis coche-le chaque jour."
          action={{ label: 'Créer une habitude', onPress: addHabit }}
        />
      )}
      {planned.length > 0 && (
        <HeroSurface>
          <View style={styles.hero} accessible accessibilityLabel={`${done} sur ${planned.length} aujourd'hui`}>
            <ProgressRing
              size={64}
              strokeWidth={6}
              progress={done / planned.length}
              trackColor="rgba(255, 255, 255, 0.09)"
            >
              <AppText variant="label" tabular maxFontSizeMultiplier={1}>
                {done}/{planned.length}
              </AppText>
            </ProgressRing>
            <View style={styles.heroText}>
              <AppText variant="heading">
                {done === planned.length
                  ? 'Toutes faites, bravo !'
                  : `Encore ${plural(planned.length - done, 'habitude')} aujourd’hui`}
              </AppText>
              <AppText variant="caption" muted>
                {bestStreak > 0
                  ? `Plus longue série en cours : ${plural(bestStreak, 'jour')}`
                  : 'Commence une série dès aujourd’hui'}
              </AppText>
            </View>
          </View>
        </HeroSurface>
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
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg },
  heroText: { flex: 1, gap: 2 },
});
