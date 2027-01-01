import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ColorField, FieldTitle, FormScreen, Hint, TitleField } from '@/components/Form';
import { PropertyRow, RowGroup } from '@/components/ListRow';
import { NotFound } from '@/components/NotFound';
import { confirmDelete } from '@/components/Overlays';
import { askForReminders } from '@/components/ReminderField';
import { TimeSheet } from '@/components/TimeSheet';
import { WeekdayPicker } from '@/components/WeekdayPicker';
import { IconPicker } from '@/features/habits/IconPicker';
import { DEFAULT_HABIT_ICON } from '@/features/habits/icons';
import { deleteHabit, getHabit, saveHabit, type HabitInput } from '@/features/habits/repository';
import { useQuery } from '@/hooks/useData';
import { useFormActions } from '@/hooks/useFormActions';
import { defaultItemColor } from '@/theme';
import { toDayKey } from '@/utils/dates';

export default function HabitFormScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ? Number(params.id) : null;
  const habit = useQuery(getHabit, id ?? -1);

  if (habit === undefined) return null;
  if (id !== null && habit === null) return <NotFound />;
  const initial: HabitInput = habit ?? {
    name: '',
    icon: DEFAULT_HABIT_ICON,
    color: defaultItemColor,
    weekdays: '1111111',
    reminder_time: null,
  };
  return <HabitForm id={id} initial={initial} />;
}

function HabitForm({ id, initial }: { id: number | null; initial: HabitInput }) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [choosingTime, setChoosingTime] = useState(false);
  const { busy, submit } = useFormActions(dirty);
  const update = (changes: Partial<HabitInput>) => {
    setDirty(true);
    setForm((current) => ({ ...current, ...changes }));
  };
  const hasDays = form.weekdays.includes('1');

  return (
    <FormScreen
      canSave={!busy && form.name.trim() !== '' && hasDays}
      onSave={() => void submit((db) => saveHabit(db, id, form, toDayKey(new Date()), Date.now()))}
      onDelete={
        id === null
          ? undefined
          : () =>
              confirmDelete('Supprimer cette habitude ?', 'Tout son historique sera aussi supprimé.', () => {
                // Le détail de l'habitude n'existe plus : on revient à la liste.
                void submit(
                  (db) => deleteHabit(db, id),
                  () => router.dismissTo('/habits'),
                );
              })
      }>
      <Stack.Screen options={{ title: id === null ? 'Nouvelle habitude' : "Modifier l'habitude" }} />
      <TitleField
        label="Nom"
        placeholder="Lire 20 minutes"
        autoFocus={id === null}
        maxLength={100}
        value={form.name}
        onChangeText={(name) => update({ name })}
      />
      <View>
        <FieldTitle>Jours prévus</FieldTitle>
        <WeekdayPicker value={form.weekdays} color={form.color} onChange={(weekdays) => update({ weekdays })} />
      </View>
      {!hasDays && <Hint tone="danger">Choisis au moins un jour.</Hint>}
      <RowGroup>
        <PropertyRow
          icon="bell"
          label="Rappel"
          value={form.reminder_time}
          onPress={() => setChoosingTime(true)}
          onClear={() => update({ reminder_time: null })}
        />
      </RowGroup>
      <View>
        <FieldTitle>Icône</FieldTitle>
        <IconPicker value={form.icon} color={form.color} onChange={(icon) => update({ icon })} />
      </View>
      <ColorField value={form.color} onChange={(color) => update({ color })} />
      <TimeSheet
        visible={choosingTime}
        onClose={() => setChoosingTime(false)}
        title="Rappel"
        value={form.reminder_time}
        onChange={(reminder_time) => {
          update({ reminder_time });
          void askForReminders();
        }}
      />
    </FormScreen>
  );
}
