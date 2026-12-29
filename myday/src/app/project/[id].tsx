import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { NotFound } from '@/components/NotFound';
import { ProgressBar } from '@/components/Progress';
import { SectionTitle, StackScreen } from '@/components/Screen';
import { describeProject, projectProgress } from '@/features/projects/ProjectCard';
import { getProject, setProjectDone } from '@/features/projects/repository';
import { listProjectTasks } from '@/features/tasks/repository';
import { TaskRow } from '@/features/tasks/TaskRow';
import { useMutation, useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { spacing } from '@/theme';

export default function ProjectScreen() {
  const router = useRouter();
  const today = useToday();
  const mutate = useMutation();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const project = useQuery(getProject, id);
  const tasks = useQuery(listProjectTasks, id);

  if (project === undefined || !tasks) return null;
  if (project === null) return <NotFound />;
  const done = project.completed_at !== null;

  return (
    <StackScreen>
      <Stack.Screen
        options={{
          title: project.name,
          headerRight: () => (
            <IconButton
              icon="create-outline"
              label="Modifier le projet"
              onPress={() => router.push({ pathname: '/project-form', params: { id } })}
            />
          ),
        }}
      />
      <Card style={styles.summary}>
        {project.description !== '' && <AppText>{project.description}</AppText>}
        <ProgressBar progress={projectProgress(project)} color={project.color} />
        <AppText variant="caption" muted>
          {describeProject(project, today)}
        </AppText>
      </Card>
      <SectionTitle title="Tâches" />
      {tasks.length === 0 && <EmptyState icon="checkbox-outline" message="Aucune tâche dans ce projet." />}
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} today={today} showProject={false} />
      ))}
      <View style={styles.actions}>
        {!done && (
          <Button
            icon="add"
            label="Ajouter une tâche"
            onPress={() => router.push({ pathname: '/task-form', params: { projectId: id } })}
          />
        )}
        <Button
          variant="secondary"
          icon={done ? 'refresh' : 'checkmark-done'}
          label={done ? 'Rouvrir le projet' : 'Marquer le projet comme terminé'}
          onPress={() => mutate((db) => setProjectDone(db, id, !done, Date.now()))}
        />
      </View>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  summary: { gap: spacing.md },
  actions: { gap: spacing.md, marginTop: spacing.sm },
});
