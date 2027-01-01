import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { placeOf } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { NotFound } from '@/components/NotFound';
import { showToast } from '@/components/Overlays';
import { ProgressBar } from '@/components/Progress';
import { SectionTitle, StackScreen } from '@/components/Screen';
import { describeProject, projectProgress } from '@/features/projects/ProjectCard';
import { getProject, setProjectDone } from '@/features/projects/repository';
import { listProjectTasks } from '@/features/tasks/repository';
import { TaskRow } from '@/features/tasks/TaskRow';
import { useMutation, useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { colors, gutter, radius, spacing } from '@/theme';

export default function ProjectScreen() {
  const router = useRouter();
  const today = useToday();
  const mutate = useMutation();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const project = useQuery(getProject, id);
  const tasks = useQuery(listProjectTasks, id);

  if (project === undefined || !tasks) return null;
  if (project === null) return <NotFound />;
  const completed = project.completed_at !== null;
  const open = tasks.filter((task) => task.completed_at === null);
  const done = tasks.filter((task) => task.completed_at !== null);
  const { text, late } = describeProject(project, today);

  const setDone = (next: boolean) => void mutate((db) => setProjectDone(db, id, next, Date.now()));
  const finish = () => {
    setDone(true);
    showToast({ text: 'Projet terminé, bravo !', action: { label: 'Annuler', onPress: () => setDone(false) } });
  };
  const addTask = () => router.push({ pathname: '/quick-add', params: { projectId: id } });

  return (
    <StackScreen>
      <Stack.Screen
        options={{
          title: '',
          headerRight: () => (
            <IconButton
              icon="pencil"
              size={19}
              label="Modifier le projet"
              onPress={() => router.push({ pathname: '/project-form', params: { id } })}
            />
          ),
        }}
      />
      <View style={styles.header}>
        <View style={styles.title}>
          <View style={[styles.dot, { backgroundColor: project.color }]} />
          <AppText variant="title" accessibilityRole="header" style={styles.flex}>
            {project.name}
          </AppText>
        </View>
        {project.description !== '' && <AppText muted>{project.description}</AppText>}
        <View style={styles.progress}>
          <ProgressBar progress={projectProgress(project)} color={project.color} height={5} />
          <View style={styles.progressText}>
            <AppText variant="caption" muted style={[styles.flex, late && { color: colors.danger }]}>
              {text}
            </AppText>
            <AppText variant="caption" muted tabular>
              {project.done_tasks}/{project.total_tasks}
            </AppText>
          </View>
        </View>
      </View>

      {tasks.length === 0 ? (
        <EmptyState
          icon="list-todo"
          title="Aucune tâche dans ce projet"
          message="Découpe ton projet en petites étapes."
          action={completed ? undefined : { label: 'Ajouter une tâche', onPress: addTask }}
        />
      ) : (
        <SectionTitle
          title="À faire"
          detail={String(open.length)}
          action={
            !completed && <IconButton icon="plus" color={colors.accent} label="Ajouter une tâche" onPress={addTask} />
          }
        />
      )}
      {open.map((task, index) => (
        <TaskRow key={task.id} task={task} today={today} showProject={false} place={placeOf(index, open.length)} />
      ))}
      {done.length > 0 && <SectionTitle title="Terminées" detail={String(done.length)} />}
      {done.map((task, index) => (
        <TaskRow key={task.id} task={task} today={today} showProject={false} place={placeOf(index, done.length)} />
      ))}
      <Button
        variant={completed ? 'secondary' : 'ghost'}
        icon={completed ? 'rotate-ccw' : 'check-check'}
        label={completed ? 'Rouvrir le projet' : 'Marquer le projet comme terminé'}
        onPress={() => (completed ? setDone(false) : finish())}
        style={styles.finish}
      />
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { gap: spacing.sm, paddingHorizontal: gutter, paddingTop: spacing.sm, paddingBottom: spacing.xs },
  title: { flexDirection: 'row', gap: spacing.md },
  dot: { width: 12, height: 12, marginTop: 10, borderRadius: radius.full },
  progress: { gap: spacing.sm, paddingTop: spacing.md },
  progressText: { flexDirection: 'row' },
  finish: { marginTop: spacing.xl, marginHorizontal: spacing.lg },
});
