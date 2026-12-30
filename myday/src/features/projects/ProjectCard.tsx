import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { CardRow, SINGLE_ROW, type RowPlace } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { ProgressRing } from '@/components/Progress';
import { colors, spacing } from '@/theme';
import { formatDayShort, plural, type DayKey } from '@/utils/dates';

import type { Project } from './repository';

export function describeProject(project: Project, today: DayKey): { text: string; late: boolean } {
  const left = project.total_tasks - project.done_tasks;
  const tasks =
    project.total_tasks === 0
      ? 'Aucune tâche'
      : left === 0
        ? 'Toutes les tâches sont faites'
        : `${plural(left, 'tâche')} à faire`;
  if (project.completed_at !== null) return { text: 'Terminé', late: false };
  if (!project.due_date) return { text: tasks, late: false };
  const late = project.due_date < today;
  const day = formatDayShort(project.due_date, today)
    .toLowerCase()
    .replace(/^(?=\d)/, 'le ');
  return { text: `${tasks} · ${late ? 'en retard depuis' : 'pour'} ${day}`, late };
}

export const projectProgress = (project: Project) =>
  project.total_tasks === 0 ? 0 : project.done_tasks / project.total_tasks;

interface ProjectCardProps {
  project: Project;
  today: DayKey;
  place?: RowPlace;
}

export function ProjectCard({ project, today, place = SINGLE_ROW }: ProjectCardProps) {
  const router = useRouter();
  const { text, late } = describeProject(project, today);
  const done = project.completed_at !== null;
  const progress = projectProgress(project);
  return (
    <CardRow place={place}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${project.name}, ${text}`}
        onPress={() => router.push({ pathname: '/project/[id]', params: { id: project.id } })}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <ProgressRing size={44} strokeWidth={4} progress={done ? 1 : progress} color={project.color}>
          {done ? (
            <Icon name="check" size={18} color={project.color} />
          ) : (
            <AppText variant="caption" tabular maxFontSizeMultiplier={1} style={styles.percent}>
              {Math.round(progress * 100)}
            </AppText>
          )}
        </ProgressRing>
        <View style={styles.text}>
          <AppText numberOfLines={2} style={done && { color: colors.textMuted }}>
            {project.name}
          </AppText>
          <AppText variant="caption" muted style={late && { color: colors.danger }}>
            {text}
          </AppText>
        </View>
        <Icon name="chevron-right" size={18} color={colors.textFaint} />
      </Pressable>
    </CardRow>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  pressed: { backgroundColor: colors.cardRaised },
  percent: { fontSize: 12 },
  text: { flex: 1, gap: 2 },
});
