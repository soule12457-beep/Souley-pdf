import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AppText } from '@/components/AppText';
import { DateField, TimeField } from '@/components/DateTimeFields';
import { ColorField, Field, FormScreen, TextField } from '@/components/Form';
import { NotFound } from '@/components/NotFound';
import { ReminderField } from '@/components/ReminderField';
import { deleteEvent, getEvent, saveEvent, type EventInput } from '@/features/agenda/repository';
import { useQuery } from '@/hooks/useData';
import { useFormActions } from '@/hooks/useFormActions';
import { useToday } from '@/hooks/useToday';
import { colors, defaultItemColor } from '@/theme';
import { confirmDelete } from '@/utils/confirm';

export default function EventFormScreen() {
  const params = useLocalSearchParams<{ id?: string; day?: string }>();
  const today = useToday();
  const id = params.id ? Number(params.id) : null;
  const event = useQuery(getEvent, id ?? -1);

  if (event === undefined) return null;
  if (id !== null && event === null) return <NotFound />;
  const initial: EventInput = event ?? {
    title: '',
    notes: '',
    location: '',
    color: defaultItemColor,
    day: params.day ?? today,
    start_time: null,
    end_time: null,
    reminder_minutes: null,
  };
  return <EventForm id={id} initial={initial} />;
}

function EventForm({ id, initial }: { id: number | null; initial: EventInput }) {
  const { busy, submit } = useFormActions();
  const [form, setForm] = useState(initial);
  const update = (changes: Partial<EventInput>) => setForm((current) => ({ ...current, ...changes }));
  const invalidEnd = form.start_time !== null && form.end_time !== null && form.end_time <= form.start_time;

  return (
    <FormScreen
      canSave={!busy && form.title.trim() !== '' && !invalidEnd}
      onSave={() => submit((db) => saveEvent(db, id, form, Date.now()))}
      onDelete={
        id === null
          ? undefined
          : () =>
              confirmDelete('Supprimer cet événement ?', 'Cette action est définitive.', () => {
                void submit((db) => deleteEvent(db, id));
              })
      }>
      <TextField
        label="Titre"
        placeholder="Nom de l'événement"
        autoFocus={id === null}
        maxLength={200}
        value={form.title}
        onChangeText={(title) => update({ title })}
      />
      <Field label="Date">
        <DateField label="Date" value={form.day} onChange={(day) => update({ day })} />
      </Field>
      <Field label="Début" hint={form.start_time ? undefined : "Sans heure, l'événement dure toute la journée."}>
        <TimeField
          label="Heure de début"
          value={form.start_time}
          onChange={(start_time) => update({ start_time })}
          onClear={() => update({ start_time: null, end_time: null, reminder_minutes: null })}
        />
      </Field>
      {form.start_time && (
        <>
          <Field label="Fin (facultatif)">
            <TimeField
              label="Heure de fin"
              value={form.end_time}
              onChange={(end_time) => update({ end_time })}
              onClear={() => update({ end_time: null })}
            />
            {invalidEnd && (
              <AppText variant="caption" accessibilityLiveRegion="polite" style={{ color: colors.danger }}>
                {"L'heure de fin doit être après l'heure de début."}
              </AppText>
            )}
          </Field>
          <ReminderField value={form.reminder_minutes} onChange={(reminder_minutes) => update({ reminder_minutes })} />
        </>
      )}
      <TextField label="Lieu" maxLength={200} value={form.location} onChangeText={(location) => update({ location })} />
      <ColorField value={form.color} onChange={(color) => update({ color })} />
      <TextField label="Notes" multiline value={form.notes} onChangeText={(notes) => update({ notes })} />
    </FormScreen>
  );
}
