import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ProgressRing } from '@/components/Progress';
import { getTask } from '@/features/tasks/repository';
import { useMutation, useQuery } from '@/hooks/useData';
import { spacing } from '@/theme';
import { formatClock } from '@/utils/dates';

import { finishTimer, storeTimer } from './repository';
import { elapsedMs, MIN_SESSION_MS, pauseTimer, resumeTimer, type FocusTimer } from './timer';

export function ActiveTimer({ timer }: { timer: FocusTimer }) {
  useKeepAwake();
  const mutate = useMutation();
  const [now, setNow] = useState(() => Date.now());
  const task = useQuery(getTask, timer.taskId ?? -1);
  const paused = timer.runningSince === null;

  useEffect(() => {
    if (paused) return;
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [paused]);

  const elapsed = elapsedMs(timer, now);
  const isFocus = timer.phase === 'focus';
  // On arrondit vers le haut le temps restant : 25:00 s'affiche au départ, 00:00 seulement à la fin.
  const seconds =
    timer.plannedMs === null ? Math.floor(elapsed / 1000) : Math.ceil((timer.plannedMs - elapsed) / 1000);
  const willBeSaved = isFocus && elapsed >= MIN_SESSION_MS;

  const togglePause = () => {
    const instant = Date.now();
    setNow(instant);
    void mutate((db) => storeTimer(db, paused ? resumeTimer(timer, instant) : pauseTimer(timer, instant)));
  };

  return (
    <Card style={styles.card}>
      <AppText variant="label" muted>
        {isFocus ? (paused ? 'Session en pause' : 'Concentration') : paused ? 'Pause suspendue' : 'Pause'}
      </AppText>
      <ProgressRing size={220} strokeWidth={12} progress={timer.plannedMs === null ? 0 : elapsed / timer.plannedMs}>
        <AppText maxFontSizeMultiplier={1} accessibilityRole="timer" style={styles.clock}>
          {formatClock(Math.max(0, seconds))}
        </AppText>
      </ProgressRing>
      {task && <AppText style={styles.centered}>{task.title}</AppText>}
      <View style={styles.actions}>
        <Button
          style={styles.action}
          icon={paused ? 'play' : 'pause'}
          label={paused ? 'Reprendre' : 'Pause'}
          onPress={togglePause}
        />
        <Button
          style={styles.action}
          variant="secondary"
          icon="stop"
          label={willBeSaved ? 'Terminer' : 'Arrêter'}
          onPress={() => mutate((db) => finishTimer(db, timer, Date.now()))}
        />
      </View>
      {isFocus && (
        <AppText variant="caption" muted style={styles.centered}>
          {willBeSaved
            ? 'Si tu termines maintenant, le temps déjà passé est enregistré.'
            : "Une session est enregistrée à partir d'une minute."}
        </AppText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xl },
  clock: { fontSize: 44, lineHeight: 54, fontWeight: '700', fontVariant: ['tabular-nums'] },
  centered: { textAlign: 'center' },
  actions: { flexDirection: 'row', gap: spacing.md, alignSelf: 'stretch' },
  action: { flex: 1 },
});
