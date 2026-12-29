import { useRouter } from 'expo-router';

import { EmptyState } from '@/components/EmptyState';
import { SectionTitle, TabScreen } from '@/components/Screen';
import { HabitCard } from '@/features/habits/HabitCard';
import { listHabits } from '@/features/habits/repository';
import { useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';

export default function HabitsScreen() {
  const router = useRouter();
  const today = useToday();
  const habits = useQuery(listHabits, today);
  const planned = habits?.filter((habit) => habit.scheduledToday) ?? [];
  const others = habits?.filter((habit) => !habit.scheduledToday) ?? [];
  const addHabit = () => router.push('/habit-form');

  return (
    <TabScreen
      title="Habitudes"
      subtitle={planned.length > 0 ? `${planned.filter((habit) => habit.doneToday).length} sur ${planned.length} aujourd'hui` : undefined}
      fab={{ label: 'Ajouter une habitude', onPress: addHabit }}>
      {habits?.length === 0 && (
        <EmptyState
          icon="repeat-outline"
          message="Crée ta première habitude, puis coche-la chaque jour."
          action={{ label: 'Créer une habitude', onPress: addHabit }}
        />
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
