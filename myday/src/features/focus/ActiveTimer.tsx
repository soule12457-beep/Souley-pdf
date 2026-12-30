import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ProgressRing } from '@/components/Progress';
import { getTask } from '@/features/tasks/repository';
import { useMutation, useQuery } from '@/hooks/useData';
import { colors, fonts, gutter, spacing } from '@/theme';
import { formatClock } from '@/utils/dates';

import { finishTimer, storeTimer } from './repository';
import { elapsedMs, MIN_SESSION_MS, pauseTimer, resumeTimer, type FocusTimer } from './timer';

export function ActiveTimer({ timer, ringSize }: { timer: FocusTimer; ringSize: number }) {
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
  const seconds = timer.plannedMs === null ? Math.floor(elapsed / 1000) : Math.ceil((timer.plannedMs - elapsed) / 1000);
  const willBeSaved = isFocus && elapsed >= MIN_SESSION_MS;

  const togglePause = () => {
    const instant = Date.now();
    setNow(instant);
    void mutate((db) => storeTimer(db, paused ? resumeTimer(timer, instant) : pauseTimer(timer, instant)));
  };

  return (
    <View style={styles.root}>
      <ProgressRing
        size={ringSize}
        strokeWidth={8}
        color={paused ? colors.textFaint : isFocus ? colors.accent : colors.success}
        progress={timer.plannedMs === null ? 0 : elapsed / timer.plannedMs}
      >
        <AppText maxFontSizeMultiplier={1} tabular accessibilityRole="timer" style={clockStyle}>
          {formatClock(Math.max(0, seconds))}
        </AppText>
        <AppText variant="label" muted>
          {isFocus ? (paused ? 'Session en pause' : 'Concentration') : paused ? 'Pause suspendue' : 'Pause'}
        </AppText>
      </ProgressRing>
      <View style={styles.task}>
        {task && (
          <AppText variant="heading" numberOfLines={2} style={styles.centered}>
            {task.title}
          </AppText>
        )}
        {isFocus && !willBeSaved && (
          <AppText variant="caption" muted style={styles.centered}>
            Une session est enregistrée à partir d’une minute.
          </AppText>
        )}
      </View>
      <View style={styles.actions}>
        <Button
          style={styles.action}
          variant="secondary"
          icon="square"
          label={willBeSaved ? 'Terminer' : 'Arrêter'}
          onPress={() => void mutate((db) => finishTimer(db, timer, Date.now()))}
        />
        <Button
          style={styles.action}
          icon={paused ? 'play' : 'pause'}
          label={paused ? 'Reprendre' : 'Pause'}
          onPress={togglePause}
        />
      </View>
    </View>
  );
}

/** Grand affichage du temps, commun au réglage et au minuteur en marche. */
export const clockStyle = { fontFamily: fonts.titleMedium, fontSize: 50, lineHeight: 62, letterSpacing: -1.8 } as const;

const styles = StyleSheet.create({
  root: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, paddingHorizontal: gutter },
  task: { minHeight: 44, gap: spacing.xs, justifyContent: 'center' },
  centered: { textAlign: 'center' },
  actions: { flexDirection: 'row', gap: spacing.md, alignSelf: 'stretch' },
  action: { flex: 1, minHeight: 54 },
});
