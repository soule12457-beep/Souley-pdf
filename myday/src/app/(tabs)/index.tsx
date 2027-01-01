import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { Card, placeOf } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Icon, type IconName } from '@/components/Icon';
import { ListRow, RowGroup } from '@/components/ListRow';
import { Loading } from '@/components/Loading';
import { showToast } from '@/components/Overlays';
import { SectionTitle, TabScreen } from '@/components/Screen';
import { OptionSheet, type Option } from '@/components/Sheet';
import { EventRow } from '@/features/agenda/EventRow';
import { NextEventBanner } from '@/features/agenda/NextEventBanner';
import { getNextEvent, listEventsOfDay, type AgendaEvent } from '@/features/agenda/repository';
import { DaySummary } from '@/features/day/DaySummary';
import { WeekCard } from '@/features/day/WeekCard';
import { getFocusSeconds, getStoredTimer } from '@/features/focus/repository';
import { HabitBubble } from '@/features/habits/HabitCard';
import { listHabits } from '@/features/habits/repository';
import { describe, findConflicts } from '@/features/organize/engine';
import { getOrganization } from '@/features/organize/repository';
import { listProjects } from '@/features/projects/repository';
import { getPreferences } from '@/features/settings/preferences';
import { getStats } from '@/features/stats/repository';
import { listTodayTasks, moveTasks, taskProgress } from '@/features/tasks/repository';
import { TaskRow } from '@/features/tasks/TaskRow';
import { useMutation, useQuery } from '@/hooks/useData';
import { useMinute, useToday } from '@/hooks/useToday';
import { colors, radius, spacing } from '@/theme';
import { addDays, capitalize, formatDayLong, formatDuration, plural, startOfWeek } from '@/utils/dates';

type Creation = 'task' | 'event' | 'habit' | 'project';

const CREATIONS: Option<Creation>[] = [
  { value: 'task', label: 'Tâche', icon: 'circle-check' },
  { value: 'event', label: 'Événement', icon: 'calendar-plus' },
  { value: 'habit', label: 'Habitude', icon: 'repeat' },
  { value: 'project', label: 'Projet', icon: 'folder-plus' },
];

export default function HomeScreen() {
  const router = useRouter();
  const mutate = useMutation();
  const today = useToday();
  const minute = useMinute();
  const [creating, setCreating] = useState(false);
  const tasks = useQuery(listTodayTasks, today);
  const events = useQuery(listEventsOfDay, today);
  const nextEvent = useQuery(getNextEvent, today, minute);
  const habits = useQuery(listHabits, today);
  const focusSeconds = useQuery(getFocusSeconds, today);
  const timer = useQuery(getStoredTimer);
  const projects = useQuery(listProjects);
  const week = useQuery(getStats, addDays(startOfWeek(today), 6), 7);
  const preferences = useQuery(getPreferences);
  const organization = useQuery(getOrganization, today, minute);

  const create = (kind: Creation) => {
    if (kind === 'task') router.push({ pathname: '/quick-add', params: { day: today } });
    else if (kind === 'event') router.push({ pathname: '/quick-add', params: { day: today, kind } });
    else if (kind === 'habit') router.push('/habit-form');
    else router.push('/project-form');
  };
  const frame = {
    title: "Aujourd'hui",
    subtitle: capitalize(formatDayLong(today)),
    actions: (
      <>
        <IconButton icon="search" label="Rechercher" onPress={() => router.push('/search')} />
        <IconButton icon="settings" label="Réglages" onPress={() => router.push('/settings')} />
      </>
    ),
    fab: { label: 'Créer', onPress: () => setCreating(true) },
  };
  if (!tasks || !events || !habits || !projects || !week || !preferences || nextEvent === undefined || focusSeconds === undefined) {
    return <TabScreen {...frame}><Loading /></TabScreen>;
  }

  const late = tasks.filter((task) => task.completed_at === null && task.due_date !== null && task.due_date < today);
  // Les plus importantes sont montrées à part : elles ne se perdent plus en bas du programme.
  const important = tasks.filter((task) => task.completed_at === null && task.priority === 2 && !late.includes(task));
  const dayTasks = tasks.filter((task) => !late.includes(task) && !important.includes(task));
  const inConflict = new Set(findConflicts(events).flat());
  const proposals = preferences.homeOrganize && organization ? describe(organization) : '';
  const dayHabits = habits.filter((habit) => habit.scheduledToday);
  const tasksDone = tasks.filter((task) => task.completed_at !== null).length;
  const habitsDone = dayHabits.filter((habit) => habit.doneToday).length;
  const isPast = (event: AgendaEvent) => (event.end_time ?? event.start_time ?? '24:00') < minute;
  const activeProjects = projects.filter((project) => project.completed_at === null).length;

  // Tâches et événements mêlés dans l'ordre des heures, ce qui n'a pas d'heure à la fin.
  const program = [
    ...events.map((event) => ({ key: `event-${event.id}`, time: event.start_time ?? '00:00', event, task: null })),
    ...dayTasks.map((task) => ({
      key: `task-${task.id}`,
      time: task.completed_at !== null ? '30:00' : (task.due_time ?? '25:00'),
      event: null,
      task,
    })),
  ].sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));

  const postponeAll = () => {
    const previous = late.map((task) => ({ id: task.id, day: task.due_date! }));
    void mutate((db) =>
      moveTasks(
        db,
        late.map((task) => task.id),
        today,
      ),
    ).then((moved) => {
      if (!moved) return;
      showToast({
        text: `${plural(previous.length, 'tâche')} ${previous.length > 1 ? 'replacées' : 'replacée'} aujourd'hui`,
        action: {
          label: 'Annuler',
          onPress: () =>
            void mutate(async (db) => {
              for (const { id, day } of previous) await moveTasks(db, [id], day);
            }),
        },
      });
    });
  };

  return (
    <>
      <TabScreen {...frame}>
        <DaySummary
          done={tasksDone + habitsDone}
          total={tasks.length + dayHabits.length}
          progress={tasks.reduce((sum, task) => sum + taskProgress(task), 0) + habitsDone}
          subtasks={{
            done: tasks.reduce((sum, task) => sum + task.subtasks_done, 0),
            total: tasks.reduce((sum, task) => sum + task.subtasks_total, 0),
          }}
          metrics={[
            {
              icon: 'circle-check',
              label: 'Tâches',
              value: String(tasksDone),
              of: String(tasks.length),
              onPress: () => router.navigate('/tasks'),
            },
            {
              icon: 'repeat',
              label: 'Habitudes',
              value: String(habitsDone),
              of: String(dayHabits.length),
              onPress: () => router.navigate('/habits'),
            },
            {
              icon: 'timer',
              label: 'Focus',
              value: formatDuration(focusSeconds),
              onPress: () => router.navigate('/focus'),
            },
          ]}
        />

        <View style={styles.quick}>
          <QuickButton icon="circle-check" label="Tâche" onPress={() => create('task')} />
          <QuickButton icon="calendar-plus" label="Événement" onPress={() => create('event')} />
        </View>

        {timer ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Revenir au minuteur en cours"
            onPress={() => router.navigate('/focus')}
            style={({ pressed }) => [styles.banner, pressed && styles.pressed]}
          >
            <Icon name="timer" size={22} color={colors.accent} />
            <AppText variant="heading" style={styles.flex}>
              {timer.phase === 'focus' ? 'Session Focus en cours' : 'Pause en cours'}
            </AppText>
            <Icon name="chevron-right" size={18} color={colors.accent} />
          </Pressable>
        ) : (
          nextEvent?.day === today && nextEvent.start_time && <NextEventBanner event={nextEvent} minute={minute} />
        )}

        {proposals !== '' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Organiser ma journée : ${proposals}`}
            onPress={() => router.push('/organize')}
            style={({ pressed }) => [styles.organize, pressed && styles.pressed]}
          >
            <Icon name="calendar-check" size={20} color={colors.accent} />
            <View style={styles.flex}>
              <AppText>Organiser ma journée</AppText>
              <AppText variant="caption" muted tabular>
                {proposals}
              </AppText>
            </View>
            <Icon name="chevron-right" size={18} color={colors.textFaint} />
          </Pressable>
        )}

        {late.length > 0 && (
          <>
            <SectionTitle
              title="En retard"
              detail={String(late.length)}
              color={colors.danger}
              action={<Button variant="ghost" label="Tout mettre à aujourd'hui" onPress={postponeAll} />}
            />
            {late.map((task, index) => (
              <TaskRow key={task.id} task={task} today={today} place={placeOf(index, late.length)} />
            ))}
          </>
        )}

        {important.length > 0 && (
          <>
            <SectionTitle title="Important" detail={String(important.length)} />
            {important.map((task, index) => (
              <TaskRow key={task.id} task={task} today={today} place={placeOf(index, important.length)} />
            ))}
          </>
        )}

        {program.length > 0 ? (
          <>
            <SectionTitle title="Programme" detail={String(program.length)} />
            {program.map(({ key, event, task }, index) =>
              event ? (
                <EventRow key={key} event={event} past={isPast(event)} conflict={inConflict.has(event)} place={placeOf(index, program.length)} />
              ) : (
                <TaskRow
                  key={key}
                  task={task!}
                  today={today}
                  showDay={false}
                  timeColumn
                  place={placeOf(index, program.length)}
                />
              ),
            )}
          </>
        ) : (
          late.length === 0 && important.length === 0 && (
            <EmptyState
              icon="sun"
              title="Ta journée est libre"
              message="Ajoute ce que tu veux accomplir aujourd'hui."
            />
          )
        )}

        {preferences.homeHabits && dayHabits.length > 0 && (
          <>
            <SectionTitle title="Habitudes" detail={`${habitsDone}/${dayHabits.length}`} />
            <Card style={styles.habitsCard}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.habits}>
                {dayHabits.map((habit) => (
                  <HabitBubble key={habit.id} habit={habit} today={today} />
                ))}
              </ScrollView>
            </Card>
          </>
        )}

        {preferences.homeWeek && (
          <>
            <SectionTitle title="Cette semaine" />
            <WeekCard days={week} today={today} />
          </>
        )}
        {preferences.homeProjects && (
          <View style={styles.links}>
            <RowGroup>
              <ListRow
                icon="folder"
                label="Projets"
                detail={activeProjects > 0 ? `${activeProjects} en cours` : 'Aucun en cours'}
                onPress={() => router.push('/projects')}
              />
            </RowGroup>
          </View>
        )}
      </TabScreen>
      <OptionSheet
        visible={creating}
        onClose={() => setCreating(false)}
        title="Créer"
        options={CREATIONS}
        onSelect={create}
      />
    </>
  );
}

/** Ajout en un seul appui, pour ce qui sert tous les jours. */
function QuickButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ajout rapide : ${label.toLowerCase()}`}
      onPress={onPress}
      style={({ pressed }) => [styles.quickButton, pressed && styles.pressed]}
    >
      <Icon name={icon} size={18} color={colors.accent} />
      <AppText variant="label" numberOfLines={1} style={styles.shrink}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  quick: { flexDirection: 'row', gap: spacing.sm, marginHorizontal: spacing.lg, marginTop: spacing.sm },
  quickButton: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.card,
  },
  flex: { flex: 1 },
  banner: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.accentSoft,
  },
  organize: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.card,
  },
  pressed: { opacity: 0.75 },
  habitsCard: { paddingHorizontal: 0, paddingVertical: spacing.md },
  habits: { gap: spacing.sm, paddingHorizontal: spacing.md },
  links: { marginTop: spacing.md },
});
