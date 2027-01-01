import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Appear } from '@/components/Appear';
import { AppText } from '@/components/AppText';
import { IconButton } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { ColorSheet } from '@/components/ColorGrid';
import { DateSheet } from '@/components/DateSheet';
import { Icon } from '@/components/Icon';
import { showToast } from '@/components/Overlays';
import { askForReminders, REMINDER_OPTIONS, reminderLabel } from '@/components/ReminderField';
import { Segmented } from '@/components/Segmented';
import { OptionSheet } from '@/components/Sheet';
import { TimeSheet } from '@/components/TimeSheet';
import { EVENT_REPEAT_OPTIONS, optionOf, repeatFrom } from '@/features/agenda/repeatOptions';
import { listEventsOfDay, saveEvent, type EventInput } from '@/features/agenda/repository';
import { findOverlaps } from '@/features/organize/engine';
import { describeOverlaps } from '@/features/organize/text';
import { listProjects } from '@/features/projects/repository';
import { getPreferences } from '@/features/settings/preferences';
import { parseQuickTask, type Detected } from '@/features/tasks/quickParse';
import { saveTask, type Priority, type TaskInput } from '@/features/tasks/repository';
import { DURATION_OPTIONS, PRIORITY_OPTIONS, projectOptions } from '@/features/tasks/TaskFields';
import { useMutation, useQuery } from '@/hooks/useData';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useToday } from '@/hooks/useToday';
import { colors, defaultItemColor, fonts, gutter, radius, spacing, toTone } from '@/theme';
import { endAfter, formatDayMedium, formatDuration, toMinutes } from '@/utils/dates';
import { occurrenceFrom, REPEAT_LABELS, repeatLabel, type Repeat } from '@/utils/recurrence';

type Kind = 'task' | 'event';
const KINDS = [
  { value: 'task', label: 'Tâche' },
  { value: 'event', label: 'Événement' },
] as const;

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

type Panel = 'color' | 'duration' | 'date' | 'time' | 'end' | 'repeat' | 'reminder' | 'priority' | 'project';
/** Choix faits à la main ; ils passent avant ce qui est reconnu dans le texte. */
type Manual = Partial<Pick<TaskInput, 'due_date' | 'due_time' | 'reminder_minutes' | 'priority' | 'project_id' | 'duration'>> & {
  /** Propres aux événements. */
  end_time?: string | null;
  repeat?: Repeat | null;
  tone?: string | null;
};

/** Texte gardé si le panneau est fermé par mégarde avant l'ajout. */
let unsavedText = '';
const keepText = (text: string) => {
  unsavedText = text;
};

/** Ajout express d'une tâche ou d'un événement : une phrase suffit, par exemple « Appeler Paul demain à 14h ». */
export default function QuickAddScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ day?: string; projectId?: string; kind?: Kind }>();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardVisible();
  const today = useToday();
  // Les raccourcis de l'icône ne connaissent pas la date : ils disent « today ».
  const givenDay = params.day && !DAY_KEY.test(params.day) ? today : (params.day ?? null);
  const mutate = useMutation();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const projects = (useQuery(listProjects) ?? []).filter((project) => project.completed_at === null);
  const preferences = useQuery(getPreferences);
  const defaultReminder = preferences?.defaultReminder ?? null;
  const [kind, setKind] = useState<Kind>(params.kind ?? 'task');
  const isEvent = kind === 'event';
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
  const parsed = parseQuickTask(text, today, isEvent ? new Set([...ignored, 'priority' as const]) : ignored, isEvent);
  const dueTime = manual.due_time !== undefined ? manual.due_time : parsed.time;
  const defaultDay = noDefaultDay ? null : givenDay;
  const chosenDate =
    manual.due_date !== undefined ? manual.due_date : (parsed.date ?? defaultDay ?? (dueTime ? today : null));
  // Un événement a toujours un jour.
  const dueDate = chosenDate ?? (isEvent ? (givenDay ?? today) : null);
  const priority: Priority = manual.priority ?? parsed.priority ?? 0;
  const repeat = dueDate ? parsed.repeat : null;
  const reminder = dueDate && dueTime ? (manual.reminder_minutes !== undefined ? manual.reminder_minutes : defaultReminder) : null;
  const project = projects.find((item) => item.id === manual.project_id);
  const eventRepeat = manual.repeat !== undefined ? manual.repeat : (parsed.days ?? parsed.repeat);
  const endTime =
    dueTime && (manual.end_time !== undefined
      ? manual.end_time
      : manual.due_time === undefined && parsed.end
        ? parsed.end
        : endAfter(dueTime, preferences?.eventMinutes ?? 60));
  const invalidEnd = isEvent && Boolean(dueTime && endTime && toMinutes(endTime) <= toMinutes(dueTime));
  const canSave = !busy && parsed.title !== '' && !invalidEnd && preferences !== undefined;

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
    duration: manual.duration ?? null,
  };

  const event: EventInput = {
    title: parsed.title,
    notes: '',
    location: '',
    color: defaultItemColor,
    day: dueDate ?? today,
    start_time: dueTime,
    end_time: endTime,
    reminder_minutes: reminder,
    repeat: eventRepeat,
    repeat_until: null,
    tone: manual.tone ?? null,
  };
  const overlaps = findOverlaps(useQuery(listEventsOfDay, event.day) ?? [], event);

  const save = async () => {
    if (!canSave) return;
    setBusy(true);
    if (await mutate((db) => (isEvent ? saveEvent(db, null, event, Date.now()) : saveTask(db, null, task, Date.now())))) {
      // Le premier jour d'une série peut être après la date choisie.
      const day = isEvent && eventRepeat ? occurrenceFrom(event.day, eventRepeat, event.day) : dueDate;
      const added = isEvent ? 'Ajouté' : 'Ajoutée';
      showToast({ text: day ? `${added} : ${formatDayMedium(day, today).toLowerCase()}` : 'Tâche ajoutée' });
      // Le panneau reste ouvert pour enchaîner plusieurs ajouts.
      changeText('');
      setManual(defaults);
      setIgnored(new Set());
      input.current?.focus();
    }
    setBusy(false);
  };
  const openFullForm = () => {
    keepText('');
    if (isEvent) router.replace({ pathname: '/event-form', params: { draft: JSON.stringify(event) } });
    else router.replace({ pathname: '/task-form', params: { draft: JSON.stringify(task) } });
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
        <View style={styles.kinds}>
          <Segmented options={KINDS} value={kind} onChange={setKind} />
        </View>
        <View style={styles.inputRow}>
          <TextInput
            ref={input}
            autoFocus
            accessibilityLabel="Titre"
            placeholder={isEvent ? "Nom de l'événement" : 'Que dois-tu faire ?'}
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
            {isEvent ? 'Exemple : Dentiste mardi à 14h30' : 'Exemple : Appeler Paul demain à 14h !!'}
          </AppText>
        )}
        {invalidEnd && (
          <AppText variant="caption" accessibilityLiveRegion="polite" style={styles.invalid}>
            {"L'heure de fin doit être après l'heure de début."}
          </AppText>
        )}
        {isEvent && !invalidEnd && overlaps.length > 0 && (
          <AppText variant="caption" accessibilityLiveRegion="polite" style={styles.warning}>
            {describeOverlaps(overlaps)}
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
                dueDate && !isEvent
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
              label={dueTime ?? (isEvent ? 'Toute la journée' : 'Heure')}
              selected={dueTime !== null}
              onPress={() => setPanel('time')}
              onClear={
                dueTime
                  ? () => {
                      if (manual.due_time === undefined) ignore('time');
                      change({ due_time: undefined, end_time: undefined });
                    }
                  : undefined
              }
            />
            {isEvent && dueTime && (
              <Chip
                icon="arrow-right"
                label={endTime ? `Fin ${endTime}` : 'Fin'}
                selected={endTime !== null}
                onPress={() => setPanel('end')}
                onClear={endTime ? () => change({ end_time: null }) : undefined}
              />
            )}
            {dueDate && dueTime && (
              <Chip
                icon="bell"
                label={reminderLabel(reminder) ?? 'Rappel'}
                selected={reminder !== null}
                onPress={() => setPanel('reminder')}
              />
            )}
            {isEvent && (
              <Chip
                icon="repeat"
                label={eventRepeat ? repeatLabel(eventRepeat) : 'Répéter'}
                selected={eventRepeat !== null}
                onPress={() => setPanel('repeat')}
                onClear={eventRepeat ? () => change({ repeat: null }) : undefined}
              />
            )}
            {isEvent && (
              <Chip
                dotColor={manual.tone ?? defaultItemColor}
                label="Couleur"
                selected={Boolean(manual.tone)}
                onPress={() => setPanel('color')}
              />
            )}
            {isEvent && <Chip icon="map-pin" label="Lieu et notes" selected={false} onPress={openFullForm} />}
            {!isEvent && repeat && <Chip icon="repeat" label={REPEAT_LABELS[repeat]} selected onPress={() => ignore('repeat')} onClear={() => ignore('repeat')} />}
            {!isEvent && (
              <Chip
                icon="flag"
                label={priority === 0 ? 'Priorité' : PRIORITY_OPTIONS[priority].label}
                selected={priority !== 0}
                onPress={() => setPanel('priority')}
              />
            )}
            {!isEvent && (
              <Chip
                icon="hourglass"
                label={manual.duration ? formatDuration(manual.duration * 60) : 'Durée'}
                selected={Boolean(manual.duration)}
                onPress={() => setPanel('duration')}
              />
            )}
            {!isEvent && (
              <Chip icon="list-todo" label="Description et sous-tâches" selected={false} onPress={openFullForm} />
            )}
            {!isEvent && projects.length > 0 && (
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

      <ColorSheet
        {...sheet('color')}
        value={manual.tone ?? defaultItemColor}
        onChange={(color) => change({ tone: toTone(color) })}
      />
      <OptionSheet
        {...sheet('duration')}
        title="Durée estimée"
        options={DURATION_OPTIONS}
        value={manual.duration ?? null}
        onSelect={(duration) => change({ duration })}
      />
      <DateSheet {...sheet('date')} value={dueDate} onChange={(due_date) => change({ due_date })} />
      <TimeSheet {...sheet('time')} value={dueTime} onChange={(due_time) => change({ due_time })} />
      <TimeSheet {...sheet('end')} title="Fin" value={endTime} onChange={(end_time) => change({ end_time })} />
      <OptionSheet
        {...sheet('repeat')}
        title="Répéter"
        options={EVENT_REPEAT_OPTIONS}
        value={optionOf(eventRepeat)}
        onSelect={(option) => {
          const next = repeatFrom(option, event.day, eventRepeat);
          // Le choix des jours se fait dans le formulaire complet, déjà rempli.
          if (option === 'days') {
            keepText('');
            router.replace({ pathname: '/event-form', params: { draft: JSON.stringify({ ...event, repeat: next }) } });
          } else change({ repeat: next });
        }}
      />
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
  kinds: { paddingHorizontal: spacing.lg },
  invalid: { paddingHorizontal: gutter, color: colors.danger },
  warning: { paddingHorizontal: gutter, color: colors.warning },
  inputRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: gutter, paddingRight: spacing.sm },
  input: { flex: 1, minHeight: 48, fontFamily: fonts.medium, fontSize: 18, letterSpacing: -0.2, color: colors.text },
  example: { marginTop: -spacing.sm, paddingHorizontal: gutter, color: colors.textFaint },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingRight: spacing.md },
  chips: { gap: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.sm },
  send: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.accentFill },
  sendDisabled: { backgroundColor: colors.cardRaised },
  pressed: { transform: [{ scale: 0.94 }] },
});
