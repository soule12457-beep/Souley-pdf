import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { ListRow } from '@/components/ListRow';
import { showToast } from '@/components/Overlays';
import { ProgressBar } from '@/components/Progress';
import { SectionTitle, TabScreen } from '@/components/Screen';
import { OptionSheet, type Option } from '@/components/Sheet';
import { EventRow } from '@/features/agenda/EventRow';
import { NextEventBanner } from '@/features/agenda/NextEventBanner';
import { getNextEvent, listEventsOfDay, type AgendaEvent } from '@/features/agenda/repository';
import { getFocusSeconds, getStoredTimer } from '@/features/focus/repository';
import { HabitBubble } from '@/features/habits/HabitCard';
import { listHabits } from '@/features/habits/repository';
import { listProjects } from '@/features/projects/repository';
import { listTodayTasks, moveTasks } from '@/features/tasks/repository';
import { TaskRow } from '@/features/tasks/TaskRow';
import { useMutation, useQuery } from '@/hooks/useData';
import { useMinute, useToday } from '@/hooks/useToday';
import { colors, gutter, radius, spacing } from '@/theme';
import { capitalize, formatDayLong, formatDuration, plural } from '@/utils/dates';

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

  const create = (kind: Creation) => {
    if (kind === 'task') router.push({ pathname: '/quick-add', params: { day: today } });
    else if (kind === 'event') router.push({ pathname: '/event-form', params: { day: today } });
    else if (kind === 'habit') router.push('/habit-form');
    else router.push('/project-form');
  };
  const frame = {
    title: capitalize(formatDayLong(today)),
    actions: (
      <>
        <IconButton icon="search" label="Rechercher" onPress={() => router.push('/search')} />
        <IconButton icon="settings" label="Réglages" onPress={() => router.push('/settings')} />
      </>
    ),
    fab: { label: 'Créer', onPress: () => setCreating(true) },
  };
  if (!tasks || !events || !habits || !projects || nextEvent === undefined || focusSeconds === undefined) {
    return <TabScreen {...frame}>{null}</TabScreen>;
  }

  const late = tasks.filter((task) => task.completed_at === null && task.due_date !== null && task.due_date < today);
  const dayTasks = tasks.filter((task) => !late.includes(task));
  const dayHabits = habits.filter((habit) => habit.scheduledToday);
  const total = tasks.length + dayHabits.length;
  const done =
    tasks.filter((task) => task.completed_at !== null).length + dayHabits.filter((habit) => habit.doneToday).length;
  const openTasks = tasks.filter((task) => task.completed_at === null).length;
  const isPast = (event: AgendaEvent) => (event.end_time ?? event.start_time ?? '24:00') < minute;
  const eventsLeft = events.filter((event) => !isPast(event)).length;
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

  const summary = [
    openTasks > 0 ? plural(openTasks, 'tâche') : '',
    eventsLeft > 0 ? plural(eventsLeft, 'événement') : '',
  ].filter(Boolean);
  const subtitle =
    summary.length > 0 ? `${summary.join(' et ')} à venir`
    : total > 0 && done === total ? 'Tout est fait, bravo !'
    : 'Rien d’urgent pour l’instant';

  const postponeAll = () => {
    const previous = late.map((task) => ({ id: task.id, day: task.due_date! }));
    void mutate((db) => moveTasks(db, late.map((task) => task.id), today)).then((moved) => {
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
      <TabScreen {...frame} subtitle={subtitle}>
        {total > 0 && (
          <View style={styles.progress} accessible accessibilityLabel={`${done} sur ${total} faits aujourd'hui`}>
            <View style={styles.flex}>
              <ProgressBar progress={done / total} height={5} />
            </View>
            <AppText variant="caption" muted tabular>
              {done}/{total}
            </AppText>
          </View>
        )}

        {timer ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Revenir au minuteur en cours"
            onPress={() => router.navigate('/focus')}
            style={({ pressed }) => [styles.banner, pressed && styles.pressed]}>
            <Icon name="timer" size={22} color={colors.accent} />
            <AppText variant="heading" style={styles.flex}>
              {timer.phase === 'focus' ? 'Session Focus en cours' : 'Pause en cours'}
            </AppText>
            <Icon name="chevron-right" size={18} color={colors.accent} />
          </Pressable>
        ) : (
          nextEvent?.day === today && nextEvent.start_time && <NextEventBanner event={nextEvent} minute={minute} />
        )}

        {late.length > 0 && (
          <>
            <SectionTitle
              title="En retard"
              detail={String(late.length)}
              color={colors.danger}
              action={<Button variant="ghost" label="Tout mettre à aujourd'hui" onPress={postponeAll} />}
            />
            {late.map((task) => (
              <TaskRow key={task.id} task={task} today={today} />
            ))}
          </>
        )}

        {program.length > 0 ? (
          <>
            <SectionTitle title="Programme" />
            {program.map(({ key, event, task }) =>
              event ? (
                <EventRow key={key} event={event} past={isPast(event)} />
              ) : (
                <TaskRow key={key} task={task!} today={today} showDay={false} timeColumn />
              ),
            )}
          </>
        ) : (
          late.length === 0 && (
            <EmptyState
              icon="sun"
              title="Ta journée est libre"
              message="Ajoute ce que tu veux accomplir aujourd'hui."
              action={{ label: 'Ajouter une tâche', onPress: () => create('task') }}
            />
          )
        )}

        {dayHabits.length > 0 && (
          <>
            <SectionTitle title="Habitudes" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.habits}>
              {dayHabits.map((habit) => (
                <HabitBubble key={habit.id} habit={habit} today={today} />
              ))}
            </ScrollView>
          </>
        )}

        <View style={styles.links}>
          <ListRow
            icon="folder"
            label="Projets"
            detail={activeProjects > 0 ? `${activeProjects} en cours` : 'Aucun en cours'}
            onPress={() => router.push('/projects')}
          />
          <ListRow
            icon="chart-no-axes-column"
            label="Statistiques"
            detail={`${formatDuration(focusSeconds)} de Focus aujourd'hui`}
            onPress={() => router.push('/stats')}
          />
        </View>
      </TabScreen>
      <OptionSheet visible={creating} onClose={() => setCreating(false)} title="Créer" options={CREATIONS} onSelect={create} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: gutter, paddingBottom: spacing.sm },
  banner: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.accentSoft,
  },
  pressed: { opacity: 0.75 },
  habits: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  links: { marginTop: spacing.xl, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
