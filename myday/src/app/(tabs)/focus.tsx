import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Appear } from '@/components/Appear';
import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { Card } from '@/components/Card';
import { Gradient } from '@/components/Gradient';
import { Icon, type IconName } from '@/components/Icon';
import { PropertyRow, RowGroup } from '@/components/ListRow';
import { showToast } from '@/components/Overlays';
import { SectionTitle, TabScreen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { OptionSheet } from '@/components/Sheet';
import { getSetting, setSetting } from '@/database/settings';
import { ActiveTimer } from '@/features/focus/ActiveTimer';
import { DurationSheet, MAX_MINUTES } from '@/features/focus/DurationSheet';
import { clockStyle, FocusDial } from '@/features/focus/FocusDial';
import { FocusSummaryCard } from '@/features/focus/FocusStats';
import {
  beginTimer, clearFocusResult, countSessions, getFocusResult, getFocusSeconds, getStoredTimer, type FocusResult,
} from '@/features/focus/repository';
import { getSoundSettings } from '@/features/focus/sound';
import { SoundPanel } from '@/features/focus/SoundPanel';
import { startTimer, type FocusPhase } from '@/features/focus/timer';
import { getTask, listOpenTasks, setTaskDone } from '@/features/tasks/repository';
import { useMutation, useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { requestNotificationPermission } from '@/services/notifications';
import { playChime, updateSoundscape } from '@/services/soundscape';
import { colors, gutter, radius, spacing } from '@/theme';
import { formatDuration, plural } from '@/utils/dates';

const PHASES = [
  { value: 'focus', label: 'Concentration' },
  { value: 'break', label: 'Pause' },
] as const;

const PRESETS: Record<FocusPhase, number[]> = { focus: [15, 25, 45, 60, 90], break: [5, 10, 15, 20] };
/** Durée qui remplit le cadran au réglage : le tracé donne une idée de la longueur choisie. */
const FULL_DIAL: Record<FocusPhase, number> = { focus: 90, break: 30 };
/** Mode libre, sans durée fixée. */
const FREE = 0;
const SETTINGS: Record<FocusPhase, { key: string; fallback: number }> = {
  focus: { key: 'focus_minutes', fallback: 25 },
  break: { key: 'break_minutes', fallback: 5 },
};
const STEP = 5;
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
  const sound = useQuery(getSoundSettings);
  const [phase, setPhase] = useState<FocusPhase>('focus');
  const [taskId, setTaskId] = useState<number | null>(null);
  const ringSize = Math.round(Math.min(width - 72, height * 0.4, 310));
  // Au réglage, le cercle laisse la place au bouton « Démarrer » sur les petits écrans.
  const setupRing = Math.round(Math.max(170, Math.min(ringSize, height - 400)));

  // L'écoute d'essai s'arrête en quittant l'écran.
  useFocusEffect(useCallback(() => () => updateSoundscape({ preview: false }), []));

  if (timer === undefined || result === undefined || sessions === undefined) {
    return <TabScreen title="Focus">{null}</TabScreen>;
  }

  const start = async (next: FocusPhase, minutes: number, task: number | null) => {
    if (minutes > 0 && (await requestNotificationPermission()) === 'denied') {
      showToast({ text: 'Notifications bloquées : tu ne seras pas prévenu à la fin.', tone: 'error' });
    }
    const started = await mutate((db) =>
      beginTimer(
        db,
        startTimer(next, minutes > 0 ? minutes * 60_000 : null, next === 'focus' ? task : null, Date.now()),
      ),
    );
    if (started && next === 'focus' && sound?.enabled && sound.chimes) void playChime('start');
  };
  const history = (
    <IconButton icon="history" label="Historique des sessions" onPress={() => router.push('/focus-history')} />
  );

  if (timer) {
    // Une clé par étape : chacune s'ouvre en haut de page, même lancée depuis le bas de la précédente.
    return (
      <TabScreen key="timer" title="Focus" actions={history}>
        <Appear style={styles.active}>
          <ActiveTimer key={timer.startedAt} timer={timer} ringSize={ringSize} />
        </Appear>
      </TabScreen>
    );
  }
  const subtitle =
    sessions > 0 ? `${plural(sessions, 'session')} aujourd’hui, ${formatDuration(focusSeconds ?? 0)}` : 'Une chose à la fois';
  return (
    <TabScreen key={result ? 'result' : 'setup'} title="Focus" subtitle={subtitle} actions={history}>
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
  const [customizing, setCustomizing] = useState(false);
  const minutes = saved ? Number(saved) : fallback;
  // La tâche choisie a pu être terminée ou supprimée entre-temps.
  const task = tasks.find((item) => item.id === taskId);
  const setMinutes = (value: number) => void mutate((db) => setSetting(db, key, String(value)));

  const isFocus = phase === 'focus';
  const custom = minutes !== FREE && !PRESETS[phase].includes(minutes);
  const figure = minutes === FREE ? 'Libre' : String(minutes);

  return (
    <View style={styles.setup}>
      <View style={styles.phases}>
        <Segmented
          options={PHASES}
          value={phase}
          onChange={(next) => {
            updateSoundscape({ preview: false });
            onPhase(next);
          }}
        />
      </View>
      <FocusDial size={ringSize} tone={phase} progress={minutes / FULL_DIAL[phase]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={minutes === FREE ? 'Durée : libre' : `Durée : ${minutes} minutes`}
          accessibilityHint="Ouvre le choix d'une durée personnalisée"
          onPress={() => setCustomizing(true)}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <AppText maxFontSizeMultiplier={1} tabular style={[clockStyle(ringSize, figure), styles.centered]}>
            {figure}
          </AppText>
        </Pressable>
        <View style={styles.adjust}>
          <IconButton
            icon="minus"
            label={`${STEP} minutes de moins`}
            disabled={minutes <= STEP}
            onPress={() => setMinutes(Math.max(STEP, minutes - STEP))}
          />
          <AppText variant="label" muted>
            {minutes === FREE ? 'sans limite' : minutes > 1 ? 'minutes' : 'minute'}
          </AppText>
          <IconButton
            icon="plus"
            label={`${STEP} minutes de plus`}
            disabled={minutes >= MAX_MINUTES}
            onPress={() => setMinutes(Math.min(MAX_MINUTES, minutes + STEP))}
          />
        </View>
      </FocusDial>
      <View style={styles.presets}>
        {PRESETS[phase].map((value) => (
          <Preset key={value} label={String(value)} selected={value === minutes} onPress={() => setMinutes(value)} />
        ))}
      </View>
      <View style={[styles.presets, styles.secondRow]}>
        <Preset
          icon="sliders-horizontal"
          label={custom ? `Autre durée : ${minutes} min` : 'Autre durée'}
          selected={custom}
          onPress={() => setCustomizing(true)}
        />
        {isFocus && (
          <Preset icon="infinity" label="Sans limite" selected={minutes === FREE} onPress={() => setMinutes(FREE)} />
        )}
      </View>
      <View style={styles.wide}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isFocus ? 'Démarrer' : 'Commencer la pause'}
          onPress={() => void onStart(phase, minutes, task?.id ?? null)}
          style={({ pressed }) => [styles.launch, pressed && styles.pressed]}
        >
          <Gradient from="#8F7BF4" to="#5F46D2" />
          <Icon name={isFocus ? 'play' : 'coffee'} size={20} color={colors.onAccent} />
          <AppText variant="heading" style={styles.launchText}>
            {isFocus ? 'Démarrer' : 'Commencer la pause'}
          </AppText>
        </Pressable>
        {isFocus && tasks.length > 0 && (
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
      </View>
      {isFocus && (
        <View style={styles.section}>
          <SectionTitle title="Ambiance sonore" />
          <Card style={styles.sound}>
            <SoundPanel timer={null} />
          </Card>
        </View>
      )}
      <View style={styles.section}>
        <SectionTitle title="Ma concentration" />
        <FocusSummaryCard />
      </View>
      <DurationSheet
        visible={customizing}
        onClose={() => setCustomizing(false)}
        initial={minutes === FREE ? fallback : minutes}
        onSelect={setMinutes}
      />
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

interface PresetProps {
  label: string;
  icon?: IconName;
  selected: boolean;
  onPress: () => void;
}

/** Durée proposée ; toutes celles d'une rangée ont la même largeur. */
function Preset({ label, icon, selected, onPress }: PresetProps) {
  const color = selected ? colors.accent : colors.textMuted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.preset, selected && styles.presetSelected, pressed && styles.pressed]}
    >
      {icon && <Icon name={icon} size={16} color={color} />}
      <AppText variant="label" tabular numberOfLines={1} style={{ color }}>
        {label}
      </AppText>
    </Pressable>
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
    <Appear style={styles.finished}>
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
    </Appear>
  );
}

const styles = StyleSheet.create({
  active: { paddingTop: spacing.lg },
  setup: { alignItems: 'center', gap: spacing.lg, paddingTop: spacing.xs },
  presets: { alignSelf: 'stretch', flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg },
  secondRow: { marginTop: -spacing.sm },
  preset: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: colors.cardRaised,
  },
  presetSelected: { borderColor: 'rgba(168, 152, 250, 0.45)', backgroundColor: colors.accentSoft },
  pressed: { opacity: 0.8 },
  launch: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  launchText: { color: colors.onAccent },
  section: { alignSelf: 'stretch', marginTop: -spacing.md },
  sound: { padding: 0, paddingVertical: spacing.sm },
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
