import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { ChipGroup } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { PropertyRow, RowGroup } from '@/components/ListRow';
import { showToast } from '@/components/Overlays';
import { ProgressRing } from '@/components/Progress';
import { TabScreen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { OptionSheet } from '@/components/Sheet';
import { getSetting, setSetting } from '@/database/settings';
import { ActiveTimer, clockStyle } from '@/features/focus/ActiveTimer';
import {
  beginTimer, clearFocusResult, countSessions, getFocusResult, getFocusSeconds, getStoredTimer, type FocusResult,
} from '@/features/focus/repository';
import { startTimer, type FocusPhase } from '@/features/focus/timer';
import { getTask, listOpenTasks, setTaskDone } from '@/features/tasks/repository';
import { useMutation, useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { requestNotificationPermission } from '@/services/notifications';
import { colors, durations, gutter, spacing } from '@/theme';
import { formatDuration, plural } from '@/utils/dates';

const PHASES = [
  { value: 'focus', label: 'Concentration' },
  { value: 'break', label: 'Pause' },
] as const;

/** 0 = mode libre, sans durée fixée. */
const PRESETS: Record<FocusPhase, { value: number; label: string }[]> = {
  focus: [15, 25, 45, 60].map((value) => ({ value, label: String(value) })).concat({ value: 0, label: 'Libre' }),
  break: [5, 10, 15, 20].map((value) => ({ value, label: String(value) })),
};
const SETTINGS: Record<FocusPhase, { key: string; fallback: number }> = {
  focus: { key: 'focus_minutes', fallback: 25 },
  break: { key: 'break_minutes', fallback: 5 },
};
const STEP = 5;
const MAX_MINUTES = 180;
/** Après plusieurs sessions, une pause plus longue est proposée. */
const SESSIONS_BEFORE_LONG_BREAK = 4;

export default function FocusScreen() {
  const router = useRouter();
  const today = useToday();
  const mutate = useMutation();
  const { width, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const height = windowHeight - insets.top - insets.bottom;
  const timer = useQuery(getStoredTimer);
  const result = useQuery(getFocusResult);
  const focusSeconds = useQuery(getFocusSeconds, today);
  const sessions = useQuery(countSessions, today);
  const [phase, setPhase] = useState<FocusPhase>('focus');
  const [taskId, setTaskId] = useState<number | null>(null);
  const ringSize = Math.round(Math.min(width - 88, height * 0.36, 300));
  // Au réglage, le cercle laisse la place au bouton « Démarrer » sur les petits écrans.
  const setupRing = Math.round(Math.max(150, Math.min(ringSize, height - 420)));

  if (timer === undefined || result === undefined || sessions === undefined) {
    return <TabScreen title="Focus">{null}</TabScreen>;
  }

  const start = async (next: FocusPhase, minutes: number, task: number | null) => {
    if (minutes > 0 && (await requestNotificationPermission()) === 'denied') {
      showToast({ text: 'Notifications bloquées : tu ne seras pas prévenu à la fin.', tone: 'error' });
    }
    await mutate((db) =>
      beginTimer(db, startTimer(next, minutes > 0 ? minutes * 60_000 : null, next === 'focus' ? task : null, Date.now())),
    );
  };
  const history = (
    <IconButton icon="history" label="Historique des sessions" onPress={() => router.push('/focus-history')} />
  );

  if (timer) {
    return (
      <TabScreen title="Focus" actions={history}>
        <Animated.View entering={FadeIn.duration(durations.normal)} style={styles.active}>
          <ActiveTimer key={timer.startedAt} timer={timer} ringSize={ringSize} />
        </Animated.View>
      </TabScreen>
    );
  }
  const subtitle =
    sessions > 0 ? `${plural(sessions, 'session')} aujourd’hui, ${formatDuration(focusSeconds ?? 0)}` : 'Une chose à la fois';
  return (
    <TabScreen title="Focus" subtitle={subtitle} actions={history}>
      {result ? (
        <Finished
          key={result.endedAt}
          result={result}
          breakMinutes={sessions > 0 && sessions % SESSIONS_BEFORE_LONG_BREAK === 0 ? 15 : 5}
          onStart={start}
        />
      ) : (
        <Setup phase={phase} onPhase={setPhase} taskId={taskId} onTask={setTaskId} ringSize={setupRing} onStart={start} />
      )}
    </TabScreen>
  );
}

type Start = (phase: FocusPhase, minutes: number, taskId: number | null) => Promise<void>;

interface SetupProps {
  phase: FocusPhase;
  onPhase: (phase: FocusPhase) => void;
  taskId: number | null;
  onTask: (id: number | null) => void;
  ringSize: number;
  onStart: Start;
}

function Setup({ phase, onPhase, taskId, onTask, ringSize, onStart }: SetupProps) {
  const mutate = useMutation();
  const { key, fallback } = SETTINGS[phase];
  const saved = useQuery(getSetting, key);
  const tasks = useQuery(listOpenTasks) ?? [];
  const [choosing, setChoosing] = useState(false);
  const minutes = saved ? Number(saved) : fallback;
  // La tâche choisie a pu être terminée ou supprimée entre-temps.
  const task = tasks.find((item) => item.id === taskId);
  const setMinutes = (value: number) => void mutate((db) => setSetting(db, key, String(value)));

  return (
    <View style={styles.setup}>
      <View style={styles.phases}>
        <Segmented options={PHASES} value={phase} onChange={onPhase} />
      </View>
      <ProgressRing size={ringSize} strokeWidth={8} progress={0}>
        <AppText maxFontSizeMultiplier={1} tabular style={clockStyle}>
          {minutes === 0 ? 'Libre' : minutes}
        </AppText>
        <View style={styles.adjust}>
          <IconButton
            icon="minus"
            label={`${STEP} minutes de moins`}
            disabled={minutes <= STEP}
            onPress={() => setMinutes(Math.max(STEP, minutes - STEP))}
          />
          <AppText variant="label" muted>
            {minutes === 0 ? 'sans limite' : 'minutes'}
          </AppText>
          <IconButton
            icon="plus"
            label={`${STEP} minutes de plus`}
            disabled={minutes >= MAX_MINUTES}
            onPress={() => setMinutes(Math.min(MAX_MINUTES, minutes + STEP))}
          />
        </View>
      </ProgressRing>
      <ChipGroup options={PRESETS[phase]} value={minutes} onChange={setMinutes} />
      <View style={styles.wide}>
        {phase === 'focus' && tasks.length > 0 && (
          <RowGroup>
            <PropertyRow
              icon="target"
              label="Tâche"
              value={task?.title ?? null}
              placeholder="Choisir (facultatif)"
              onPress={() => setChoosing(true)}
              onClear={() => onTask(null)}
            />
          </RowGroup>
        )}
        <Button
          icon="play"
          label={phase === 'focus' ? 'Démarrer' : 'Commencer la pause'}
          onPress={() => void onStart(phase, minutes, task?.id ?? null)}
          style={styles.start}
        />
      </View>
      <OptionSheet
        visible={choosing}
        onClose={() => setChoosing(false)}
        title="Sur quoi travailles-tu ?"
        options={tasks.map((item) => ({ value: item.id, label: item.title, color: item.project_color ?? undefined }))}
        value={task?.id ?? -1}
        onSelect={onTask}
      />
    </View>
  );
}

interface FinishedProps {
  result: FocusResult;
  breakMinutes: number;
  onStart: Start;
}

/** Fin d'un minuteur : ce qui a été fait, et la suite logique. */
function Finished({ result, breakMinutes, onStart }: FinishedProps) {
  const mutate = useMutation();
  const task = useQuery(getTask, result.taskId ?? -1);
  const minutes = Number(useQuery(getSetting, SETTINGS.focus.key) ?? SETTINGS.focus.fallback);
  const wasFocus = result.phase === 'focus';
  return (
    <Animated.View entering={FadeIn.duration(durations.normal)} style={styles.finished}>
      <View style={styles.badge}>
        <Icon name={wasFocus ? 'check' : 'coffee'} size={34} color={colors.accent} />
      </View>
      <View style={styles.finishedText}>
        <AppText variant="title" accessibilityRole="header" style={styles.centered}>
          {wasFocus ? `${formatDuration(result.seconds)} de concentration` : 'Pause terminée'}
        </AppText>
        <AppText muted style={styles.centered}>
          {wasFocus ? 'La session est enregistrée. Souffle un peu.' : 'Prêt pour une nouvelle session ?'}
        </AppText>
      </View>
      <View style={styles.wide}>
        {task && task.completed_at === null && (
          <Button
            variant="secondary"
            icon="circle-check"
            label={`Terminer « ${task.title} »`}
            onPress={() => void mutate((db) => setTaskDone(db, task.id, true, Date.now()))}
            style={styles.start}
          />
        )}
        {wasFocus ? (
          <Button
            icon="coffee"
            label={`Pause de ${breakMinutes} min`}
            onPress={() => void onStart('break', breakMinutes, null)}
            style={styles.start}
          />
        ) : (
          <Button
            icon="play"
            label={minutes === 0 ? 'Nouvelle session libre' : `Nouvelle session de ${minutes} min`}
            onPress={() => void onStart('focus', minutes, null)}
            style={styles.start}
          />
        )}
        <Button variant="ghost" label="Plus tard" onPress={() => void mutate(clearFocusResult)} style={styles.start} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  active: { paddingTop: spacing.xl },
  setup: { alignItems: 'center', gap: spacing.lg, paddingTop: spacing.xs },
  phases: { alignSelf: 'stretch', paddingHorizontal: spacing.lg },
  adjust: { flexDirection: 'row', alignItems: 'center' },
  wide: { alignSelf: 'stretch', gap: spacing.md },
  start: { minHeight: 54, marginHorizontal: spacing.lg },
  finished: { alignItems: 'center', gap: spacing.xl, paddingTop: spacing.xxl },
  finishedText: { gap: spacing.xs, paddingHorizontal: gutter },
  centered: { textAlign: 'center' },
  badge: {
    width: 88,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 30,
    backgroundColor: colors.accentSoft,
  },
});
