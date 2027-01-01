import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';

import { AppText } from '@/components/AppText';
import { CardRow, SINGLE_ROW, type RowPlace } from '@/components/Card';
import { IconButton } from '@/components/Button';
import { CheckButton } from '@/components/CheckButton';
import { Icon, type IconName } from '@/components/Icon';
import { confirmDelete, showToast } from '@/components/Overlays';
import { ProgressBar } from '@/components/Progress';
import { useMutation } from '@/hooks/useData';
import { hapticTick } from '@/services/haptics';
import { colors, durations, radius, spacing } from '@/theme';
import { addDays, formatDayShort, formatDuration, type DayKey } from '@/utils/dates';
import { REPEAT_LABELS } from '@/utils/recurrence';

import { deleteTask, moveTasks, setTaskDone, type Priority, type Task } from './repository';
import { SubtaskList } from './SubtaskList';
import { TaskMenu } from './TaskMenu';

export const PRIORITY_COLORS: Record<Priority, string> = {
  0: colors.borderStrong,
  1: colors.warning,
  2: colors.danger,
};
const PRIORITY_NAMES: Record<Priority, string> = { 0: '', 1: ', priorité moyenne', 2: ', priorité haute' };

/** Laisse voir la coche avant que la tâche change de place. */
const SETTLE_MS = 380;

interface TaskRowProps {
  task: Task;
  today: DayKey;
  /** Masqué là où le projet est déjà évident. */
  showProject?: boolean;
  /** Masqué dans une liste déjà rangée par jour. */
  showDay?: boolean;
  /** Colonne d'heure à gauche, pour le programme de la journée. */
  timeColumn?: boolean;
  /** Place dans la carte qui regroupe les tâches. */
  place?: RowPlace;
}

/**
 * Une tâche. Glisser vers la gauche permet de la reporter à demain ou de la supprimer ;
 * la flèche montre ses sous-tâches, à cocher sur place.
 */
export function TaskRow({
  task,
  today,
  showProject = true,
  showDay = true,
  timeColumn = false,
  place = SINGLE_ROW,
}: TaskRowProps) {
  const router = useRouter();
  const mutate = useMutation();
  const swipeable = useRef<SwipeableMethods>(null);
  // La coche répond tout de suite ; dès que la base a répondu, `task` change et fait foi.
  const [pending, setPending] = useState<{ task: Task; done: boolean } | null>(null);
  const done = pending?.task === task ? pending.done : task.completed_at !== null;
  // Créé au premier appui long : une longue liste n'en porte pas un par ligne.
  const [menu, setMenu] = useState<'none' | 'open' | 'closed'>('none');
  const [expanded, setExpanded] = useState(false);
  const hasSubtasks = task.subtasks_total > 0;
  const allDone = task.subtasks_done === task.subtasks_total;
  const late = !done && task.due_date !== null && task.due_date < today;

  const toggle = async () => {
    const next = !done;
    setPending({ task, done: next });
    if (!(await mutate((db) => setTaskDone(db, task.id, next, Date.now()), { settle: SETTLE_MS }))) {
      setPending(null);
      return;
    }
    if (!next) {
      showToast({ text: 'Tâche remise en cours' });
      return;
    }
    showToast({
      text: task.repeat ? 'Tâche terminée, la prochaine est prête' : 'Tâche terminée',
      action: { label: 'Annuler', onPress: () => void mutate((db) => setTaskDone(db, task.id, false, Date.now())) },
    });
  };
  const postpone = () => {
    hapticTick();
    swipeable.current?.close();
    const previous = task.due_date;
    void mutate((db) => moveTasks(db, [task.id], addDays(today, 1))).then((moved) => {
      if (!moved) return;
      showToast({
        text: 'Reportée à demain',
        action: previous
          ? { label: 'Annuler', onPress: () => void mutate((db) => moveTasks(db, [task.id], previous)) }
          : undefined,
      });
    });
  };
  const remove = () => {
    swipeable.current?.close();
    confirmDelete('Supprimer cette tâche ?', `« ${task.title} » sera définitivement supprimée.`, () => {
      void mutate((db) => deleteTask(db, task.id));
    });
  };

  const day = showDay && task.due_date ? formatDayShort(task.due_date, today) : null;
  const time = timeColumn ? null : task.due_time;
  const due = [day, time].filter(Boolean).join(', ');
  const hasProject = showProject && task.project_name !== null;
  const flagged = task.priority > 0 && !done;
  const duration = task.duration && !done ? formatDuration(task.duration * 60) : null;
  const hasDetails = due !== '' || hasProject || task.repeat !== null || hasSubtasks || duration !== null;
  const onlyFlag = flagged && !hasDetails;
  const hasMeta = flagged || hasDetails;

  return (
    <Animated.View exiting={FadeOut.duration(durations.fast)} layout={LinearTransition.duration(durations.normal)}>
      <CardRow place={place}>
        <Swipeable
          ref={swipeable}
          friction={1.6}
          overshootRight={false}
          rightThreshold={48}
          // Distance avant que le glissement prenne la main : en dessous, le doigt reste un simple appui.
          // `dragOffsetFromRight` doit être négatif, sinon le moindre tremblement annule l'appui.
          dragOffsetFromLeft={40}
          dragOffsetFromRight={-18}
          renderRightActions={() => (
            <View style={styles.actions}>
              {!done && <SwipeAction icon="calendar-clock" label="Demain" onPress={postpone} />}
              <SwipeAction icon="trash-2" label="Supprimer" danger onPress={remove} />
            </View>
          )}
        >
          <View style={[styles.row, hasSubtasks && styles.rowWithArrow]}>
            {timeColumn && (
              <AppText variant="caption" muted tabular style={styles.time}>
                {task.due_time ?? ''}
              </AppText>
            )}
            <CheckButton
              checked={done}
              ringColor={PRIORITY_COLORS[task.priority]}
              label={`Terminer la tâche ${task.title}`}
              onToggle={() => void toggle()}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${task.title}${PRIORITY_NAMES[task.priority]}`}
              accessibilityHint="Ouvre la tâche pour la modifier. Maintiens pour plus d'actions."
              onLongPress={() => {
                hapticTick();
                setMenu('open');
              }}
              onPress={() => router.push({ pathname: '/task-form', params: { id: task.id } })}
              style={({ pressed }) => [styles.content, pressed && styles.pressed]}
            >
              <AppText numberOfLines={2} style={done && styles.done}>
                {task.title}
              </AppText>
              {hasMeta && (
                <View style={styles.meta}>
                  {flagged && (
                    <View style={styles.metaItem}>
                      <Icon name="flag" size={13} color={PRIORITY_COLORS[task.priority]} />
                      {onlyFlag && (
                        <AppText variant="caption" muted>
                          {task.priority === 2 ? 'Priorité haute' : 'Priorité moyenne'}
                        </AppText>
                      )}
                    </View>
                  )}
                  {due !== '' && (
                    <AppText variant="caption" muted tabular style={late && styles.late}>
                      {due}
                    </AppText>
                  )}
                  {duration && (
                    <AppText variant="caption" muted tabular>
                      {duration}
                    </AppText>
                  )}
                  {task.repeat && (
                    <View style={styles.metaItem}>
                      <Icon name="repeat" size={13} color={colors.textFaint} />
                      {due === '' && (
                        <AppText variant="caption" muted>
                          {REPEAT_LABELS[task.repeat]}
                        </AppText>
                      )}
                    </View>
                  )}
                  {hasSubtasks && (
                    <View style={styles.metaItem}>
                      <Icon name="list-todo" size={13} color={allDone ? colors.success : colors.textFaint} />
                      <AppText variant="caption" muted tabular style={allDone && styles.allDone}>
                        {task.subtasks_done}/{task.subtasks_total}
                      </AppText>
                    </View>
                  )}
                  {hasProject && (
                    <View style={[styles.metaItem, styles.shrink]}>
                      <View style={[styles.dot, { backgroundColor: task.project_color ?? colors.accent }]} />
                      <AppText variant="caption" muted numberOfLines={1} style={styles.shrink}>
                        {task.project_name}
                      </AppText>
                    </View>
                  )}
                </View>
              )}
              {hasSubtasks && (
                <View style={styles.progress}>
                  <ProgressBar
                    height={3}
                    progress={task.subtasks_done / task.subtasks_total}
                    color={allDone ? colors.success : colors.accent}
                  />
                </View>
              )}
            </Pressable>
            {hasSubtasks && (
              <IconButton
                icon={expanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                label={`${expanded ? 'Masquer' : 'Afficher'} les sous-tâches de ${task.title}`}
                onPress={() => setExpanded(!expanded)}
              />
            )}
          </View>
        </Swipeable>
        {expanded && hasSubtasks && (
          <View style={timeColumn ? styles.subtasksWithTime : styles.subtasks}>
            <SubtaskList taskId={task.id} />
          </View>
        )}
      </CardRow>
      {menu !== 'none' && (
        <TaskMenu
          task={task}
          today={today}
          visible={menu === 'open'}
          onClose={() => setMenu('closed')}
          onDelete={remove}
        />
      )}
    </Animated.View>
  );
}

interface SwipeActionProps {
  icon: IconName;
  label: string;
  danger?: boolean;
  onPress: () => void;
}

function SwipeAction({ icon, label, danger, onPress }: SwipeActionProps) {
  const color = danger ? colors.danger : colors.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.action, { backgroundColor: danger ? colors.dangerSoft : colors.accentSoft }]}
    >
      <Icon name={icon} size={19} color={color} />
      <AppText variant="caption" numberOfLines={1} style={{ color }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingLeft: 3, paddingRight: spacing.lg, backgroundColor: colors.card },
  rowWithArrow: { alignItems: 'center', paddingRight: spacing.xs },
  progress: { paddingTop: 6, paddingRight: spacing.xs },
  subtasks: { paddingLeft: 39 },
  subtasksWithTime: { paddingLeft: 90 },
  allDone: { color: colors.success },
  time: { width: 40, marginLeft: 13, marginRight: -2, lineHeight: 48 },
  content: { flex: 1, minHeight: 52, justifyContent: 'center', gap: 2, paddingVertical: 11, marginLeft: 2 },
  pressed: { opacity: 0.6 },
  done: { color: colors.textFaint, textDecorationLine: 'line-through' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  shrink: { flexShrink: 1 },
  late: { color: colors.danger },
  dot: { width: 7, height: 7, borderRadius: radius.full },
  actions: { flexDirection: 'row', gap: spacing.xs, paddingVertical: spacing.xs, paddingRight: spacing.sm },
  action: { width: 82, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: radius.md },
});
