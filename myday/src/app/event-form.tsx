import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DateSheet } from '@/components/DateSheet';
import { ColorField, FormScreen, Hint, NotesField, PlainInput, TitleField } from '@/components/Form';
import { Icon } from '@/components/Icon';
import { PropertyRow, RowGroup } from '@/components/ListRow';
import { NotFound } from '@/components/NotFound';
import { confirmDelete } from '@/components/Overlays';
import { ReminderField } from '@/components/ReminderField';
import { OptionSheet } from '@/components/Sheet';
import { TimeSheet } from '@/components/TimeSheet';
import {
  deleteEvent, detachOccurrence, getEvent, saveEvent, skipOccurrence, type AgendaEvent, type EventInput,
} from '@/features/agenda/repository';
import { getPreferences, type Preferences } from '@/features/settings/preferences';
import { REPEAT_OPTIONS } from '@/features/tasks/TaskFields';
import { useQuery } from '@/hooks/useData';
import { useFormActions } from '@/hooks/useFormActions';
import { useToday } from '@/hooks/useToday';
import { colors, defaultItemColor, spacing } from '@/theme';
import { addDays, daysBetween, formatDayMedium, fromMinutes, toMinutes, type DayKey } from '@/utils/dates';
import { REPEAT_LABELS } from '@/utils/recurrence';


export default function EventFormScreen() {
  const params = useLocalSearchParams<{ id?: string; day?: string; time?: string }>();
  const today = useToday();
  const id = params.id ? Number(params.id) : null;
  const event = useQuery(getEvent, id ?? -1);
  const preferences = useQuery(getPreferences);

  if (event === undefined || !preferences) return null;
  if (id !== null && event === null) return <NotFound />;
  const start = params.time ?? null;
  const initial: EventInput = event
    ? // Pour une série, on affiche le jour touché et non le premier jour.
      { ...event, day: event.repeat && params.day ? params.day : event.day }
    : {
        title: '',
        notes: '',
        location: '',
        color: defaultItemColor,
        day: params.day ?? today,
        start_time: start,
        end_time: start && endAfter(start, preferences.eventMinutes),
        reminder_minutes: start ? preferences.defaultReminder : null,
        repeat: null,
        repeat_until: null,
      };
  return <EventForm key={id ?? 'new'} saved={event} initial={initial} preferences={preferences} />;
}

/** Heure de fin, ou null si elle dépasserait minuit. */
function endAfter(start: string, duration: number): string | null {
  const end = toMinutes(start) + duration;
  return end < 24 * 60 ? fromMinutes(end) : null;
}

type Panel = 'day' | 'start' | 'end' | 'repeat' | 'until' | 'save-scope' | 'delete-scope';
type Scope = 'one' | 'all';

const SCOPES = [
  { value: 'one', label: 'Cet événement seulement', icon: 'calendar' },
  { value: 'all', label: 'Toute la série', icon: 'repeat' },
] as const;

interface EventFormProps {
  saved: AgendaEvent | null;
  initial: EventInput;
  preferences: Preferences;
}

function EventForm({ saved, initial, preferences }: EventFormProps) {
  const today = useToday();
  const [form, setForm] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const { busy, submit } = useFormActions(dirty);
  const update = (changes: Partial<EventInput>) => {
    setDirty(true);
    setForm((current) => ({ ...current, ...changes }));
  };
  const sheet = (name: Panel) => ({ visible: panel === name, onClose: () => setPanel(null) });
  const id = saved?.id ?? null;
  const occurrence: DayKey | null = saved?.repeat ? initial.day : null;
  const invalidEnd = form.start_time !== null && form.end_time !== null && form.end_time <= form.start_time;
  const invalidUntil = form.repeat !== null && form.repeat_until !== null && form.repeat_until < form.day;

  /** Déplacer le début garde la même durée. */
  const setStart = (start_time: string) => {
    const duration = form.start_time && form.end_time ? toMinutes(form.end_time) - toMinutes(form.start_time) : preferences.eventMinutes;
    update({
      start_time,
      end_time: endAfter(start_time, Math.max(duration, 5)),
      // Première heure donnée : le rappel habituel est proposé.
      ...(form.start_time === null ? { reminder_minutes: preferences.defaultReminder } : {}),
    });
  };
  const save = (scope: Scope) =>
    void submit((db) => {
      if (!saved || !occurrence) return saveEvent(db, id, form, Date.now());
      if (scope === 'one') return detachOccurrence(db, saved.id, occurrence, form, Date.now());
      // Déplacer une occurrence décale toute la série d'autant de jours.
      const day = addDays(saved.day, daysBetween(occurrence, form.day));
      return saveEvent(db, saved.id, { ...form, day }, Date.now());
    });
  const remove = (scope: Scope) => {
    if (id === null) return;
    void submit((db) => (scope === 'one' && occurrence ? skipOccurrence(db, id, occurrence) : deleteEvent(db, id)));
  };

  return (
    <FormScreen
      canSave={!busy && form.title.trim() !== '' && !invalidEnd && !invalidUntil}
      onSave={() => (occurrence ? setPanel('save-scope') : save('all'))}
      onDelete={
        id === null
          ? undefined
          : () =>
              occurrence
                ? setPanel('delete-scope')
                : confirmDelete('Supprimer cet événement ?', 'Cette action est définitive.', () => remove('all'))
      }>
      <Stack.Screen options={{ title: id === null ? 'Nouvel événement' : 'Événement' }} />
      <TitleField
        label="Titre"
        placeholder="Nom de l'événement"
        autoFocus={id === null}
        maxLength={200}
        multiline
        submitBehavior="blurAndSubmit"
        value={form.title}
        onChangeText={(title) => update({ title })}
      />
      <RowGroup>
        <PropertyRow
          icon="calendar"
          label="Date"
          value={formatDayMedium(form.day, today)}
          onPress={() => setPanel('day')}
        />
        <PropertyRow
          icon="clock"
          label="Début"
          value={form.start_time}
          placeholder="Toute la journée"
          onPress={() => setPanel('start')}
          onClear={() => update({ start_time: null, end_time: null, reminder_minutes: null })}
        />
        {form.start_time && (
          <>
            <PropertyRow
              icon="arrow-right"
              label="Fin"
              value={form.end_time}
              placeholder="Non précisée"
              valueColor={invalidEnd ? colors.danger : undefined}
              onPress={() => setPanel('end')}
              onClear={() => update({ end_time: null })}
            />
            <ReminderField
              value={form.reminder_minutes}
              day={form.day}
              time={form.start_time}
              onChange={(reminder_minutes) => update({ reminder_minutes })}
            />
          </>
        )}
        <PropertyRow
          icon="repeat"
          label="Répéter"
          value={form.repeat && REPEAT_LABELS[form.repeat]}
          placeholder="Non"
          onPress={() => setPanel('repeat')}
        />
        {form.repeat && (
          <PropertyRow
            icon="flag"
            label="Jusqu'au"
            value={form.repeat_until && formatDayMedium(form.repeat_until, today)}
            placeholder="Sans fin"
            valueColor={invalidUntil ? colors.danger : undefined}
            onPress={() => setPanel('until')}
            onClear={() => update({ repeat_until: null })}
          />
        )}
      </RowGroup>
      {invalidEnd && <Hint tone="danger">{"L'heure de fin doit être après l'heure de début."}</Hint>}
      {invalidUntil && <Hint tone="danger">La série doit se terminer après son début.</Hint>}
      <RowGroup>
        <View style={styles.location}>
          <Icon name="map-pin" size={19} color={form.location ? colors.text : colors.textFaint} />
          <PlainInput
            label="Lieu"
            placeholder="Ajouter un lieu"
            maxLength={200}
            value={form.location}
            onChangeText={(location) => update({ location })}
          />
        </View>
      </RowGroup>
      <ColorField value={form.color} onChange={(color) => update({ color })} />
      <NotesField
        label="Notes"
        placeholder="Ajouter des notes"
        value={form.notes}
        onChangeText={(notes) => update({ notes })}
      />

      <DateSheet {...sheet('day')} value={form.day} onChange={(day) => update({ day })} />
      <TimeSheet {...sheet('start')} title="Début" value={form.start_time} onChange={setStart} />
      <TimeSheet
        {...sheet('end')}
        title="Fin"
        value={form.end_time ?? (form.start_time && endAfter(form.start_time, preferences.eventMinutes))}
        onChange={(end_time) => update({ end_time })}
      />
      <OptionSheet
        {...sheet('repeat')}
        title="Répéter"
        options={REPEAT_OPTIONS}
        value={form.repeat}
        onSelect={(repeat) => update({ repeat, repeat_until: repeat ? form.repeat_until : null })}
      />
      <DateSheet
        {...sheet('until')}
        title="Jusqu'au"
        value={form.repeat_until}
        onChange={(repeat_until) => update({ repeat_until })}
      />
      <OptionSheet {...sheet('save-scope')} title="Modifier" options={SCOPES} onSelect={save} />
      <OptionSheet
        {...sheet('delete-scope')}
        title="Supprimer"
        options={SCOPES.map((scope) => ({ ...scope, danger: true }))}
        onSelect={remove}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  location: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg },
});
