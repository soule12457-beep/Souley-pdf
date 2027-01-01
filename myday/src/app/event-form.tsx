import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { colorName, ColorSheet } from '@/components/ColorGrid';
import { DateSheet } from '@/components/DateSheet';
import { FormScreen, Hint, NotesField, PlainInput, TitleField } from '@/components/Form';
import { Icon } from '@/components/Icon';
import { PropertyRow, RowGroup } from '@/components/ListRow';
import { NotFound } from '@/components/NotFound';
import { confirmDelete } from '@/components/Overlays';
import { ReminderField } from '@/components/ReminderField';
import { OptionSheet } from '@/components/Sheet';
import { TimeSheet } from '@/components/TimeSheet';
import { WeekdayPicker } from '@/components/WeekdayPicker';
import { SCOPES } from '@/features/agenda/scopes';
import { EVENT_REPEAT_OPTIONS, optionOf, repeatFrom } from '@/features/agenda/repeatOptions';
import {
  deleteEvent, detachOccurrence, getEvent, getShownDay, listEventsOfDay, saveEvent, saveSeries, skipOccurrence,
  type AgendaEvent, type EventInput, type Scope,
} from '@/features/agenda/repository';
import { findOverlaps } from '@/features/organize/engine';
import { describeOverlaps } from '@/features/organize/text';
import { getPreferences, type Preferences } from '@/features/settings/preferences';
import { useQuery } from '@/hooks/useData';
import { useFormActions } from '@/hooks/useFormActions';
import { useToday } from '@/hooks/useToday';
import { colors, defaultItemColor, eventTone, radius, spacing, toTone } from '@/theme';
import { endAfter, formatDayMedium, toMinutes, type DayKey } from '@/utils/dates';
import { daysOf, moveRepeat, occurrenceFrom, repeatLabel, repeatOnDays, seriesStart } from '@/utils/recurrence';

export default function EventFormScreen() {
  const params = useLocalSearchParams<{ id?: string; day?: string; time?: string; draft?: string }>();
  const today = useToday();
  const id = params.id ? Number(params.id) : null;
  const event = useQuery(getEvent, id ?? -1);
  const shownDay = useQuery(getShownDay, id ?? -1, today);
  const preferences = useQuery(getPreferences);

  if (event === undefined || shownDay === undefined || !preferences) return null;
  if (id !== null && event === null) return <NotFound />;
  const start = params.time ?? null;
  const draft = params.draft ? (JSON.parse(params.draft) as EventInput) : null;
  const initial: EventInput = event
    ? // Pour une série, on affiche le jour touché et non le premier jour.
      { ...event, day: (event.repeat && params.day) || (shownDay ?? event.day) }
    : (draft ?? {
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
      });
  return <EventForm key={id ?? 'new'} saved={event} initial={initial} preferences={preferences} />;
}

type Panel = 'color' | 'day' | 'start' | 'end' | 'repeat' | 'until' | 'save-scope' | 'delete-scope';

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
  const days = form.repeat && daysOf(form.repeat);
  const custom = form.repeat?.startsWith('days:') ?? false;
  const noDay = days !== null && !days.includes('1');
  /** Premier jour réel de la série telle qu'elle serait enregistrée. */
  const firstDay =
    form.repeat && !noDay
      ? occurrenceFrom(
          saved?.repeat && occurrence ? seriesStart({ day: saved.day, repeat: saved.repeat }, occurrence, form.day, form.repeat) : form.day,
          form.repeat,
          '',
        )
      : null;
  const invalidUntil = firstDay !== null && form.repeat_until !== null && form.repeat_until < firstDay;

  const color = form.tone ?? defaultItemColor;
  const overlaps = findOverlaps(useQuery(listEventsOfDay, form.day) ?? [], form, id);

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
      return saveSeries(db, saved.id, occurrence, form, Date.now());
    });
  const remove = (scope: Scope) => {
    if (id === null) return;
    void submit((db) => (scope === 'one' && occurrence ? skipOccurrence(db, id, occurrence) : deleteEvent(db, id)));
  };

  return (
    <FormScreen
      canSave={!busy && form.title.trim() !== '' && !invalidEnd && !noDay && !invalidUntil}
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
      <View>
        <View style={[styles.bar, { backgroundColor: eventTone(form.tone ?? null).main }]} />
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
      </View>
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
          value={form.repeat && repeatLabel(form.repeat)}
          placeholder="Non"
          onPress={() => setPanel('repeat')}
        />
        {custom && (
          <View style={styles.days}>
            <WeekdayPicker value={days!} onChange={(next) => update({ repeat: repeatOnDays(next) })} />
          </View>
        )}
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
      {overlaps.length > 0 && !invalidEnd && (
        <Hint tone="warning">{describeOverlaps(overlaps)}</Hint>
      )}
      {invalidEnd && <Hint tone="danger">{"L'heure de fin doit être après l'heure de début."}</Hint>}
      {noDay && <Hint tone="danger">Choisis au moins un jour.</Hint>}
      {!occurrence && firstDay && firstDay !== form.day && !invalidUntil && (
        <Hint>{`Première fois : ${formatDayMedium(firstDay, today).toLowerCase()}.`}</Hint>
      )}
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
        <PropertyRow
          icon="palette"
          label="Couleur"
          value={colorName(color)}
          valueColor={colors.textMuted}
          dotColor={color}
          onPress={() => setPanel('color')}
        />
      </RowGroup>
      <NotesField
        label="Notes"
        placeholder="Ajouter des notes"
        value={form.notes}
        onChangeText={(notes) => update({ notes })}
      />

      <ColorSheet {...sheet('color')} value={color} onChange={(next) => update({ tone: toTone(next) })} />
      <DateSheet {...sheet('day')} value={form.day} onChange={(day) =>
          // Déplacer une occurrence d'une série remplace son jour de la semaine.
          update({ day, repeat: occurrence && form.repeat ? moveRepeat(form.repeat, form.day, day) : form.repeat })
        } />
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
        options={EVENT_REPEAT_OPTIONS}
        value={optionOf(form.repeat)}
        onSelect={(option) => {
          const repeat = repeatFrom(option, form.day, form.repeat);
          update({ repeat, repeat_until: repeat ? form.repeat_until : null });
        }}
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
  bar: {
    position: 'absolute', top: spacing.sm + 4, bottom: 4, left: 8, width: 4,
    borderRadius: radius.full,
  },
  days: { paddingBottom: spacing.sm },
  location: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg },
});
