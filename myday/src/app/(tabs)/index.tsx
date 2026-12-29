import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton, type IconName } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ProgressRing } from '@/components/Progress';
import { SectionTitle, TabScreen } from '@/components/Screen';
import { EventRow } from '@/features/agenda/EventRow';
import { getNextEvent } from '@/features/agenda/repository';
import { getFocusSeconds, getStoredTimer } from '@/features/focus/repository';
import { HabitCard } from '@/features/habits/HabitCard';
import { listHabits } from '@/features/habits/repository';
import { ProjectCard } from '@/features/projects/ProjectCard';
import { listProjects } from '@/features/projects/repository';
import { listTodayTasks } from '@/features/tasks/repository';
import { TaskRow } from '@/features/tasks/TaskRow';
import { useQuery } from '@/hooks/useData';
import { useMinute, useToday } from '@/hooks/useToday';
import { colors, spacing } from '@/theme';
import { capitalize, formatDayLong, formatDayShort, formatDuration } from '@/utils/dates';

const MAX_TASKS = 5;

export default function HomeScreen() {
  const router = useRouter();
  const today = useToday();
  const minute = useMinute();
  const tasks = useQuery(listTodayTasks, today);
  const habits = useQuery(listHabits, today);
  const nextEvent = useQuery(getNextEvent, today, minute);
  const focusSeconds = useQuery(getFocusSeconds, today);
  const timer = useQuery(getStoredTimer);
  const projects = useQuery(listProjects);

  const isLoading = !tasks || !habits || nextEvent === undefined || focusSeconds === undefined || !projects;
  const hour = Number(minute.slice(0, 2));
  const header = {
    title: hour >= 18 || hour < 5 ? 'Bonsoir' : 'Bonjour',
    subtitle: capitalize(formatDayLong(today)),
    action: <IconButton icon="settings-outline" label="Réglages" onPress={() => router.push('/settings')} />,
  };
  if (isLoading) return <TabScreen {...header}>{null}</TabScreen>;

  const todayHabits = habits.filter((habit) => habit.scheduledToday);
  const activeProjects = projects.filter((project) => project.completed_at === null);
  const doneTasks = tasks.filter((task) => task.completed_at !== null).length;
  const doneHabits = todayHabits.filter((habit) => habit.doneToday).length;
  const total = tasks.length + todayHabits.length;
  const progress = total === 0 ? 0 : (doneTasks + doneHabits) / total;

  return (
    <TabScreen {...header}>
      <Card style={styles.summary}>
        <ProgressRing size={92} progress={progress}>
          <AppText variant="heading" maxFontSizeMultiplier={1.1}>
            {Math.round(progress * 100)} %
          </AppText>
        </ProgressRing>
        <View style={styles.figures}>
          <Figure icon="checkbox-outline" text={`${doneTasks}/${tasks.length} tâches`} />
          <Figure icon="repeat-outline" text={`${doneHabits}/${todayHabits.length} habitudes`} />
          <Figure icon="timer-outline" text={`${formatDuration(focusSeconds)} de Focus`} />
        </View>
      </Card>

      <Button
        icon={timer ? 'timer' : 'play'}
        label={timer ? 'Revenir au minuteur en cours' : 'Démarrer une session Focus'}
        onPress={() => router.navigate('/focus')}
      />

      <SectionTitle title="Prochain événement" />
      {nextEvent ? (
        <EventRow event={nextEvent} dayLabel={formatDayShort(nextEvent.day, today)} />
      ) : (
        <EmptyState
          icon="calendar-outline"
          message="Aucun événement à venir."
          action={{ label: 'Ajouter un événement', onPress: () => router.push('/event-form') }}
        />
      )}

      <SectionTitle
        title="Tâches du jour"
        action={
          <IconButton
            icon="add"
            label="Ajouter une tâche"
            onPress={() => router.push({ pathname: '/task-form', params: { day: today } })}
          />
        }
      />
      {tasks.length === 0 ? (
        <EmptyState icon="checkbox-outline" message="Rien de prévu aujourd'hui." />
      ) : (
        tasks.slice(0, MAX_TASKS).map((task) => <TaskRow key={task.id} task={task} today={today} />)
      )}
      {tasks.length > MAX_TASKS && (
        <Button
          variant="secondary"
          label={`Voir toutes les tâches (${tasks.length - MAX_TASKS} de plus)`}
          onPress={() => router.navigate('/tasks')}
        />
      )}

      <SectionTitle title="Habitudes du jour" />
      {todayHabits.length === 0 ? (
        <EmptyState
          icon="repeat-outline"
          message="Aucune habitude prévue aujourd'hui."
          action={{ label: 'Créer une habitude', onPress: () => router.push('/habit-form') }}
        />
      ) : (
        todayHabits.map((habit) => <HabitCard key={habit.id} habit={habit} today={today} compact />)
      )}

      <SectionTitle title="Projets" />
      {activeProjects.slice(0, 2).map((project) => (
        <ProjectCard key={project.id} project={project} today={today} />
      ))}
      <View style={styles.links}>
        <LinkCard icon="folder-open-outline" label="Projets" onPress={() => router.push('/projects')} />
        <LinkCard icon="stats-chart-outline" label="Statistiques" onPress={() => router.push('/stats')} />
      </View>
    </TabScreen>
  );
}

function Figure({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.figure}>
      <Ionicons name={icon} size={18} color={colors.textMuted} />
      <AppText style={styles.figureText}>{text}</AppText>
    </View>
  );
}

function LinkCard({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Card onPress={onPress} accessibilityLabel={label} style={styles.link}>
      <Ionicons name={icon} size={24} color={colors.accent} />
      <AppText variant="label">{label}</AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  figures: { flex: 1, gap: spacing.sm },
  figure: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  figureText: { flex: 1 },
  links: { flexDirection: 'row', gap: spacing.md },
  link: { flex: 1, gap: spacing.sm },
});
