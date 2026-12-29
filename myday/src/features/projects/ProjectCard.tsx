import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { ProgressBar } from '@/components/Progress';
import { colors, radius, spacing } from '@/theme';
import { formatDayShort, type DayKey } from '@/utils/dates';

import type { Project } from './repository';

export function describeProject(project: Project, today: DayKey): string {
  const tasks =
    project.total_tasks === 0 ? 'Aucune tâche' : `${project.done_tasks}/${project.total_tasks} tâches faites`;
  if (project.completed_at !== null) return `${tasks} · Terminé`;
  if (!project.due_date) return tasks;
  const late = project.due_date < today;
  return `${tasks} · ${late ? 'En retard : ' : 'Échéance : '}${formatDayShort(project.due_date, today)}`;
}

export const projectProgress = (project: Project) =>
  project.total_tasks === 0 ? 0 : project.done_tasks / project.total_tasks;

export function ProjectCard({ project, today }: { project: Project; today: DayKey }) {
  const router = useRouter();
  return (
    <Card
      style={styles.card}
      onPress={() => router.push({ pathname: '/project/[id]', params: { id: project.id } })}>
      <View style={styles.header}>
        <View style={[styles.dot, { backgroundColor: project.color }]} />
        <AppText numberOfLines={2} style={styles.name}>
          {project.name}
        </AppText>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </View>
      <ProgressBar progress={projectProgress(project)} color={project.color} />
      <AppText variant="caption" muted>
        {describeProject(project, today)}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 12, height: 12, borderRadius: radius.full },
  name: { flex: 1 },
});
