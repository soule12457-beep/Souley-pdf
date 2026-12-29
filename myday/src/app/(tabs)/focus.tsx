import { StyleSheet, View } from 'react-native';
import { useState } from 'react';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChipGroup } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { Field } from '@/components/Form';
import { SectionTitle, TabScreen } from '@/components/Screen';
import { getSetting, setSetting } from '@/database/settings';
import { ActiveTimer } from '@/features/focus/ActiveTimer';
import {
  deleteSession, getFocusSeconds, getStoredTimer, listRecentSessions, storeTimer,
} from '@/features/focus/repository';
import { startTimer, type FocusPhase } from '@/features/focus/timer';
import { listOpenTasks } from '@/features/tasks/repository';
import { useMutation, useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { requestNotificationPermission } from '@/services/notifications';
import { spacing } from '@/theme';
import { confirmDelete } from '@/utils/confirm';
import { formatDayShort, formatDuration, toTimeKey } from '@/utils/dates';

/** 0 = mode libre, sans durée fixée. */
const FOCUS_MINUTES = [
  { value: 15, label: '15 min' },
  { value: 25, label: '25 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '1 h' },
  { value: 0, label: 'Libre' },
];
const BREAK_MINUTES = [5, 10, 15];
const DEFAULT_MINUTES = 25;
const MINUTES_KEY = 'focus_minutes';

export default function FocusScreen() {
  const today = useToday();
  const mutate = useMutation();
  const timer = useQuery(getStoredTimer);
  const savedMinutes = useQuery(getSetting, MINUTES_KEY);
  const tasks = useQuery(listOpenTasks);
  const sessions = useQuery(listRecentSessions, 10);
  const focusSeconds = useQuery(getFocusSeconds, today);
  const [chosenTaskId, setChosenTaskId] = useState<number | null>(null);

  if (timer === undefined || savedMinutes === undefined || !tasks || !sessions) {
    return <TabScreen title="Focus">{null}</TabScreen>;
  }

  const minutes = savedMinutes === null ? DEFAULT_MINUTES : Number(savedMinutes);
  // La tâche choisie a pu être terminée ou supprimée entre-temps.
  const taskId = tasks.some((task) => task.id === chosenTaskId) ? chosenTaskId : null;

  const start = async (phase: FocusPhase, duration: number) => {
    if (duration > 0) await requestNotificationPermission();
    const plannedMs = duration > 0 ? duration * 60_000 : null;
    await mutate((db) =>
      storeTimer(db, startTimer(phase, plannedMs, phase === 'focus' ? taskId : null, Date.now())),
    );
  };

  return (
    <TabScreen title="Focus" subtitle={`${formatDuration(focusSeconds ?? 0)} aujourd'hui`}>
      {timer ? (
        <ActiveTimer key={timer.startedAt} timer={timer} />
      ) : (
        <>
          <Card style={styles.setup}>
            <Field label="Durée">
              <ChipGroup
                options={FOCUS_MINUTES}
                value={minutes}
                onChange={(value) => mutate((db) => setSetting(db, MINUTES_KEY, String(value)))}
              />
            </Field>
            {tasks.length > 0 && (
              <Field label="Tâche (facultatif)">
                <ChipGroup
                  options={[
                    { value: null, label: 'Aucune' },
                    ...tasks.slice(0, 8).map((task) => ({ value: task.id, label: task.title })),
                  ]}
                  value={taskId}
                  onChange={setChosenTaskId}
                />
              </Field>
            )}
            <Button icon="play" label="Démarrer" onPress={() => start('focus', minutes)} />
          </Card>
          <Card style={styles.breaks}>
            <AppText variant="label" muted>
              Faire une pause
            </AppText>
            <View style={styles.breakRow}>
              {BREAK_MINUTES.map((value) => (
                <Button
                  key={value}
                  variant="secondary"
                  label={`${value} min`}
                  onPress={() => start('break', value)}
                  style={styles.breakButton}
                />
              ))}
            </View>
          </Card>
        </>
      )}

      <SectionTitle title="Dernières sessions" />
      {sessions.length === 0 ? (
        <EmptyState icon="timer-outline" message="Tes sessions terminées apparaîtront ici." />
      ) : (
        sessions.map((session) => (
          <Card key={session.id} style={styles.session}>
            <View style={styles.flex}>
              <AppText>{formatDuration(session.duration_seconds)}</AppText>
              <AppText variant="caption" muted numberOfLines={2}>
                {[
                  formatDayShort(session.day, today),
                  toTimeKey(new Date(session.started_at)),
                  session.task_title,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
            </View>
            <IconButton
              icon="trash-outline"
              label="Supprimer cette session"
              onPress={() =>
                confirmDelete('Supprimer cette session ?', 'Elle ne comptera plus dans tes statistiques.', () => {
                  void mutate((db) => deleteSession(db, session.id));
                })
              }
            />
          </Card>
        ))
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  setup: { gap: spacing.lg },
  breaks: { gap: spacing.md },
  breakRow: { flexDirection: 'row', gap: spacing.sm },
  breakButton: { flex: 1, paddingHorizontal: spacing.xs },
  session: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, paddingRight: spacing.xs },
  flex: { flex: 1 },
});
