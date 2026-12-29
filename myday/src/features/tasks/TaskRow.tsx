import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { AppText } from '@/components/AppText';
import { CheckButton } from '@/components/CheckButton';
import { useMutation } from '@/hooks/useData';
import { colors, radius, spacing } from '@/theme';
import { formatDayShort } from '@/utils/dates';

import { setTaskDone, type Task } from './repository';

interface TaskRowProps {
  task: Task;
  today: string;
  /** Masqué là où le projet est déjà évident. */
  showProject?: boolean;
}

export function TaskRow({ task, today, showProject = true }: TaskRowProps) {
  const router = useRouter();
  const mutate = useMutation();
  const done = task.completed_at !== null;
  const late = !done && task.due_date !== null && task.due_date < today;
  const due = [task.due_date && formatDayShort(task.due_date, today), task.due_time].filter(Boolean).join(' · ');
  const hasProject = showProject && task.project_name !== null;

  return (
    <Animated.View entering={FadeIn.duration(180)} layout={LinearTransition.duration(180)} style={styles.row}>
      <CheckButton
        checked={done}
        label={`Terminer la tâche ${task.title}`}
        onToggle={() => mutate((db) => setTaskDone(db, task.id, !done, Date.now()))}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Ouvre la tâche pour la modifier"
        onPress={() => router.push({ pathname: '/task-form', params: { id: task.id } })}
        style={({ pressed }) => [styles.content, pressed && styles.pressed]}>
        <View style={styles.titleLine}>
          <AppText muted={done} numberOfLines={2} style={[styles.title, done && styles.done]}>
            {task.title}
          </AppText>
          {!done && task.priority > 0 && (
            <Ionicons
              name="flag"
              size={16}
              color={task.priority === 2 ? colors.danger : colors.warning}
              accessibilityLabel={task.priority === 2 ? 'Priorité haute' : 'Priorité moyenne'}
            />
          )}
        </View>
        {(due !== '' || hasProject) && (
          <View style={styles.meta}>
            {due !== '' && (
              <AppText variant="caption" muted style={late && styles.late}>
                {late ? `En retard · ${due}` : due}
              </AppText>
            )}
            {hasProject && (
              <View style={styles.project}>
                <View style={[styles.dot, { backgroundColor: task.project_color ?? colors.accent }]} />
                <AppText variant="caption" muted numberOfLines={1} style={styles.projectName}>
                  {task.project_name}
                </AppText>
              </View>
            )}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.lg, overflow: 'hidden' },
  content: { flex: 1, minHeight: 60, justifyContent: 'center', gap: 2, paddingVertical: spacing.md, paddingRight: spacing.lg },
  pressed: { opacity: 0.6 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1 },
  done: { textDecorationLine: 'line-through' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md },
  late: { color: colors.danger },
  project: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  projectName: { flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: radius.full },
});
