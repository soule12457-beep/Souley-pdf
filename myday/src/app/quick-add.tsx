import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Appear } from '@/components/Appear';
import { AppText } from '@/components/AppText';
import { IconButton } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { DateSheet } from '@/components/DateSheet';
import { Icon } from '@/components/Icon';
import { showToast } from '@/components/Overlays';
import { askForReminders, REMINDER_OPTIONS, reminderLabel } from '@/components/ReminderField';
import { OptionSheet } from '@/components/Sheet';
import { TimeSheet } from '@/components/TimeSheet';
import { listProjects } from '@/features/projects/repository';
import { getPreferences } from '@/features/settings/preferences';
import { parseQuickTask, type Detected } from '@/features/tasks/quickParse';
import { saveTask, type Priority, type TaskInput } from '@/features/tasks/repository';
import { PRIORITY_OPTIONS, projectOptions } from '@/features/tasks/TaskFields';
import { useMutation, useQuery } from '@/hooks/useData';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useToday } from '@/hooks/useToday';
import { colors, fonts, gutter, radius, spacing } from '@/theme';
import { formatDayMedium } from '@/utils/dates';
import { REPEAT_LABELS } from '@/utils/recurrence';

type Panel = 'date' | 'time' | 'reminder' | 'priority' | 'project';
/** Choix faits à la main ; ils passent avant ce qui est reconnu dans le texte. */
type Manual = Partial<Pick<TaskInput, 'due_date' | 'due_time' | 'reminder_minutes' | 'priority' | 'project_id'>>;

/** Texte gardé si le panneau est fermé par mégarde avant l'ajout. */
let unsavedText = '';
const keepText = (text: string) => {
  unsavedText = text;
};

/** Ajout express d'une tâche : une phrase suffit, par exemple « Appeler Paul demain à 14h ». */
export default function QuickAddScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ day?: string; projectId?: string }>();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardVisible();
  const today = useToday();
  const mutate = useMutation();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const projects = (useQuery(listProjects) ?? []).filter((project) => project.completed_at === null);
  const defaultReminder = useQuery(getPreferences)?.defaultReminder ?? null;
  const defaults: Manual = { project_id: params.projectId ? Number(params.projectId) : null };
  const [text, setText] = useState(() => unsavedText);
  const [manual, setManual] = useState<Manual>(defaults);
  const [ignored, setIgnored] = useState<ReadonlySet<Detected>>(new Set());
  const [noDefaultDay, setNoDefaultDay] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busy, setBusy] = useState(false);

  const changeText = (next: string) => {
    keepText(next);
    setText(next);
  };
  const parsed = parseQuickTask(text, today, ignored);
  const dueTime = manual.due_time !== undefined ? manual.due_time : parsed.time;
  const defaultDay = noDefaultDay ? null : (params.day ?? null);
  const dueDate =
    manual.due_date !== undefined ? manual.due_date : (parsed.date ?? defaultDay ?? (dueTime ? today : null));
  const priority: Priority = manual.priority ?? parsed.priority ?? 0;
  const repeat = dueDate ? parsed.repeat : null;
  const reminder = dueDate && dueTime ? (manual.reminder_minutes !== undefined ? manual.reminder_minutes : defaultReminder) : null;
  const project = projects.find((item) => item.id === manual.project_id);
  const canSave = !busy && parsed.title !== '';

  const change = (changes: Manual) => setManual((current) => ({ ...current, ...changes }));
  const ignore = (kind: Detected) => setIgnored((current) => new Set(current).add(kind));
  const sheet = (name: Panel) => ({ visible: panel === name, onClose: () => setPanel(null) });
  const task: TaskInput = {
    title: parsed.title,
    notes: '',
    priority,
    due_date: dueDate,
    due_time: dueTime,
    reminder_minutes: reminder,
    project_id: project?.id ?? null,
    repeat,
  };

  const save = async () => {
    if (!canSave) return;
    setBusy(true);
    if (await mutate((db) => saveTask(db, null, task, Date.now()))) {
      showToast({ text: dueDate ? `Ajoutée : ${formatDayMedium(dueDate, today).toLowerCase()}` : 'Tâche ajoutée' });
      // Le panneau reste ouvert pour enchaîner plusieurs tâches.
      changeText('');
      setManual(defaults);
      setIgnored(new Set());
      input.current?.focus();
    }
    setBusy(false);
  };
  const openFullForm = () => {
    keepText('');
    router.replace({ pathname: '/task-form', params: { draft: JSON.stringify(task) } });
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.root}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Fermer"
        onPress={() => router.back()}
        style={styles.backdrop}
      />
      <Appear
        slide={240}
        style={[styles.panel, { paddingBottom: (keyboard ? 0 : insets.bottom) + spacing.md }]}>
        <View style={styles.inputRow}>
          <TextInput
            ref={input}
            autoFocus
            accessibilityLabel="Titre"
            placeholder="Que dois-tu faire ?"
            placeholderTextColor={colors.textFaint}
            selectionColor={colors.accentFill}
            cursorColor={colors.accent}
            maxFontSizeMultiplier={1.3}
            maxLength={200}
            returnKeyType="done"
            submitBehavior="submit"
            value={text}
            onChangeText={changeText}
            onSubmitEditing={() => void save()}
            style={styles.input}
          />
          <IconButton icon="ellipsis" label="Toutes les options" onPress={openFullForm} />
        </View>
        {text === '' && (
          <AppText variant="caption" style={styles.example}>
            {'Exemple : Appeler Paul demain à 14h !!'}
          </AppText>
        )}
        <View style={styles.bar}>
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}>
            <Chip
              icon="calendar"
              label={dueDate ? formatDayMedium(dueDate, today) : 'Date'}
              selected={dueDate !== null}
              onPress={() => setPanel('date')}
              onClear={
                dueDate
                  ? () => {
                      if (parsed.date) ignore('date');
                      setNoDefaultDay(true);
                      change({ due_date: null, due_time: null });
                    }
                  : undefined
              }
            />
            <Chip
              icon="clock"
              label={dueTime ?? 'Heure'}
              selected={dueTime !== null}
              onPress={() => setPanel('time')}
              onClear={
                dueTime
                  ? () => {
                      if (manual.due_time === undefined) ignore('time');
                      change({ due_time: undefined });
                    }
                  : undefined
              }
            />
            {dueDate && dueTime && (
              <Chip
                icon="bell"
                label={reminderLabel(reminder) ?? 'Rappel'}
                selected={reminder !== null}
                onPress={() => setPanel('reminder')}
              />
            )}
            {repeat && <Chip icon="repeat" label={REPEAT_LABELS[repeat]} selected onPress={() => ignore('repeat')} onClear={() => ignore('repeat')} />}
            <Chip
              icon="flag"
              label={priority === 0 ? 'Priorité' : PRIORITY_OPTIONS[priority].label}
              selected={priority !== 0}
              onPress={() => setPanel('priority')}
            />
            <Chip icon="list-todo" label="Description et sous-tâches" selected={false} onPress={openFullForm} />
            {projects.length > 0 && (
              <Chip
                icon={project ? undefined : 'folder'}
                dotColor={project?.color}
                label={project?.name ?? 'Projet'}
                selected={project !== undefined}
                onPress={() => setPanel('project')}
              />
            )}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ajouter"
            accessibilityState={{ disabled: !canSave }}
            disabled={!canSave}
            onPress={() => void save()}
            style={({ pressed }) => [styles.send, !canSave && styles.sendDisabled, pressed && styles.pressed]}>
            <Icon name="arrow-up" size={22} color={canSave ? colors.onAccent : colors.textFaint} />
          </Pressable>
        </View>
      </Appear>

      <DateSheet {...sheet('date')} value={dueDate} onChange={(due_date) => change({ due_date })} />
      <TimeSheet {...sheet('time')} value={dueTime} onChange={(due_time) => change({ due_time })} />
      <OptionSheet
        {...sheet('reminder')}
        title="Rappel"
        options={REMINDER_OPTIONS}
        value={reminder}
        onSelect={(reminder_minutes) => {
          change({ reminder_minutes });
          if (reminder_minutes !== null) void askForReminders();
        }}
      />
      <OptionSheet
        {...sheet('priority')}
        title="Priorité"
        options={PRIORITY_OPTIONS}
        value={priority}
        onSelect={(value: Priority) => change({ priority: value })}
      />
      <OptionSheet
        {...sheet('project')}
        title="Projet"
        options={projectOptions(projects)}
        value={project?.id ?? null}
        onSelect={(project_id) => change({ project_id })}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.backdrop },
  panel: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.card,
  },
  inputRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: gutter, paddingRight: spacing.sm },
  input: { flex: 1, minHeight: 48, fontFamily: fonts.medium, fontSize: 18, letterSpacing: -0.2, color: colors.text },
  example: { marginTop: -spacing.sm, paddingHorizontal: gutter, color: colors.textFaint },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingRight: spacing.md },
  chips: { gap: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.sm },
  send: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.accentFill },
  sendDisabled: { backgroundColor: colors.cardRaised },
  pressed: { transform: [{ scale: 0.94 }] },
});
