import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { CheckButton } from '@/components/CheckButton';
import { useMutation, useQuery } from '@/hooks/useData';
import { colors, spacing } from '@/theme';

import { listSubtasks, setSubtaskDone, type Subtask } from './repository';

/** Sous-tâches d'une tâche, à cocher sur place. La tâche elle-même reste à terminer à la main. */
export function SubtaskList({ taskId }: { taskId: number }) {
  const subtasks = useQuery(listSubtasks, taskId);
  return (
    <View style={styles.list}>
      {subtasks?.map((subtask) => (
        <SubtaskRow key={subtask.id} subtask={subtask} />
      ))}
    </View>
  );
}

function SubtaskRow({ subtask }: { subtask: Subtask }) {
  const mutate = useMutation();
  // La coche répond tout de suite ; dès que la base a répondu, `subtask` change et fait foi.
  const [pending, setPending] = useState<{ subtask: Subtask; done: boolean } | null>(null);
  const done = pending?.subtask === subtask ? pending.done : subtask.done;
  const toggle = async () => {
    setPending({ subtask, done: !done });
    if (!(await mutate((db) => setSubtaskDone(db, subtask.id, !done)))) setPending(null);
  };
  return (
    <View style={styles.row}>
      <CheckButton size={18} checked={done} label={`Sous-tâche ${subtask.title}`} onToggle={() => void toggle()} />
      <AppText variant="label" numberOfLines={3} style={[styles.title, done && styles.done]}>
        {subtask.title}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.lg },
  title: { flex: 1, paddingVertical: spacing.xs },
  done: { color: colors.textFaint, textDecorationLine: 'line-through' },
});
