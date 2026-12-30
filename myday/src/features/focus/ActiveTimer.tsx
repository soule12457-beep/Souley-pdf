import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Gradient } from '@/components/Gradient';
import { Icon, type IconName } from '@/components/Icon';
import { ProgressBar } from '@/components/Progress';
import { Sheet } from '@/components/Sheet';
import { getTask } from '@/features/tasks/repository';
import { SubtaskList } from '@/features/tasks/SubtaskList';
import { useMutation, useQuery } from '@/hooks/useData';
import { playChime, stopAmbience } from '@/services/soundscape';
import { colors, gutter, radius, spacing } from '@/theme';
import { formatClock, toTimeKey } from '@/utils/dates';

import { clockStyle, FocusDial } from './FocusDial';
import { finishTimer, storeTimer } from './repository';
import { getSoundSettings } from './sound';
import { NowPlaying, SoundPanel } from './SoundPanel';
import { elapsedMs, endsAt, MIN_SESSION_MS, pauseTimer, resumeTimer, type FocusTimer } from './timer';

/** Durée des animations d'ambiance au début d'une session et à chaque reprise. */
const LIVELY_MS = 15_000;

export function ActiveTimer({ timer, ringSize }: { timer: FocusTimer; ringSize: number }) {
  useKeepAwake();
  const mutate = useMutation();
  const [now, setNow] = useState(() => Date.now());
  const [sound, setSound] = useState(false);
  const task = useQuery(getTask, timer.taskId ?? -1);
  const settings = useQuery(getSoundSettings);
  const paused = timer.runningSince === null;

  useEffect(() => {
    if (paused) return;
    // On vérifie souvent, mais on ne redessine qu'une fois par seconde affichée.
    const second = (instant: number) => Math.floor(elapsedMs(timer, instant) / 1000);
    const interval = setInterval(
      () => setNow((shown) => (second(shown) === second(Date.now()) ? shown : Date.now())),
      250,
    );
    return () => clearInterval(interval);
  }, [paused, timer]);

  // Après quelques instants, l'écran s'apaise : moins de distraction, et la batterie dure.
  const [calm, setCalm] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timeout = setTimeout(() => setCalm(true), LIVELY_MS);
    return () => {
      clearTimeout(timeout);
      setCalm(false);
    };
  }, [paused]);

  const elapsed = elapsedMs(timer, now);
  const isFocus = timer.phase === 'focus';
  // On arrondit vers le haut le temps restant : 25:00 s'affiche au départ, 00:00 seulement à la fin.
  const seconds = timer.plannedMs === null ? Math.floor(elapsed / 1000) : Math.ceil((timer.plannedMs - elapsed) / 1000);
  const clock = formatClock(Math.max(0, seconds));
  const willBeSaved = isFocus && elapsed >= MIN_SESSION_MS;
  const end = endsAt(timer);

  const togglePause = () => {
    const instant = Date.now();
    setNow(instant);
    void mutate((db) => storeTimer(db, paused ? resumeTimer(timer, instant) : pauseTimer(timer, instant)));
  };
  const finish = () => {
    stopAmbience();
    if (willBeSaved && settings?.enabled && settings.chimes) void playChime('end');
    void mutate((db) => finishTimer(db, timer, Date.now()));
  };

  return (
    <View style={styles.root}>
      <FocusDial
        size={ringSize}
        tone={paused ? 'paused' : timer.phase}
        alive={!paused && !calm}
        progress={timer.plannedMs === null ? 0 : elapsed / timer.plannedMs}
      >
        <AppText variant="label" style={styles.phase}>
          {isFocus ? (paused ? 'Session en pause' : 'Concentration') : paused ? 'Pause suspendue' : 'Pause'}
        </AppText>
        <AppText maxFontSizeMultiplier={1} tabular accessibilityRole="timer" style={clockStyle(ringSize, clock)}>
          {clock}
        </AppText>
        <AppText variant="caption" muted tabular>
          {end !== null ? `Fin à ${toTimeKey(new Date(end))}` : timer.plannedMs === null ? 'Sans limite' : ' '}
        </AppText>
      </FocusDial>

      {(task || (isFocus && !willBeSaved)) && (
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
      )}

      <View style={styles.actions}>
        <RoundAction icon="square" label={willBeSaved ? 'Terminer' : 'Arrêter'} onPress={finish} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={paused ? 'Reprendre' : 'Pause'}
          onPress={togglePause}
          style={({ pressed }) => [styles.main, pressed && styles.pressed]}
        >
          <Gradient from="#8F7BF4" to="#5F46D2" />
          <Icon name={paused ? 'play' : 'pause'} size={30} color={colors.onAccent} />
        </Pressable>
        <RoundAction icon="headphones" label="Ambiance" disabled={!isFocus} onPress={() => setSound(true)} />
      </View>
      {isFocus && <NowPlaying calm={calm} timer={timer} onOpen={() => setSound(true)} />}

      {task && task.subtasks_total > 0 && (
        <Card style={styles.subtasks}>
          <View style={styles.subtasksHeader}>
            <AppText variant="label" style={styles.flex}>
              Sous-tâches
            </AppText>
            <AppText variant="label" muted tabular>
              {task.subtasks_done}/{task.subtasks_total}
            </AppText>
          </View>
          <View style={styles.subtasksBar}>
            <ProgressBar progress={task.subtasks_done / task.subtasks_total} />
          </View>
          <SubtaskList taskId={task.id} />
        </Card>
      )}

      <Sheet visible={sound} onClose={() => setSound(false)} title="Ambiance sonore">
        <SoundPanel timer={timer} />
      </Sheet>
    </View>
  );
}

interface RoundActionProps {
  icon: IconName;
  label: string;
  disabled?: boolean;
  onPress: () => void;
}

function RoundAction({ icon, label, disabled = false, onPress }: RoundActionProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.round, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <View style={styles.roundIcon}>
        <Icon name={icon} size={20} color={colors.text} />
      </View>
      <AppText variant="caption" muted numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, alignItems: 'center', gap: spacing.xl, paddingHorizontal: gutter },
  flex: { flex: 1 },
  phase: { color: '#BDB8D6' },
  task: { gap: spacing.xs },
  centered: { textAlign: 'center' },
  actions: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: spacing.xl },
  main: {
    width: 78,
    height: 78,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  round: { width: 78, alignItems: 'center', gap: 6, paddingTop: spacing.sm },
  roundIcon: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: '#2A2C35',
    backgroundColor: colors.cardRaised,
  },
  pressed: { opacity: 0.75, transform: [{ scale: 0.96 }] },
  disabled: { opacity: 0.35 },
  subtasks: { alignSelf: 'stretch', marginHorizontal: 0, padding: 0, paddingTop: spacing.md },
  subtasksHeader: { flexDirection: 'row', paddingHorizontal: spacing.lg },
  subtasksBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xs },
});
