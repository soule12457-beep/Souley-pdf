import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ColorField, FieldTitle, FormScreen, Hint, TitleField } from '@/components/Form';
import { Icon } from '@/components/Icon';
import { PropertyRow, RowGroup } from '@/components/ListRow';
import { NotFound } from '@/components/NotFound';
import { confirmDelete } from '@/components/Overlays';
import { askForReminders } from '@/components/ReminderField';
import { TimeSheet } from '@/components/TimeSheet';
import { HABIT_ICONS } from '@/features/habits/icons';
import { deleteHabit, getHabit, saveHabit, type HabitInput } from '@/features/habits/repository';
import { useQuery } from '@/hooks/useData';
import { useFormActions } from '@/hooks/useFormActions';
import { colors, defaultItemColor, gutter, radius, tint } from '@/theme';
import { toDayKey, WEEKDAY_INITIALS, WEEKDAY_NAMES } from '@/utils/dates';

export default function HabitFormScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ? Number(params.id) : null;
  const habit = useQuery(getHabit, id ?? -1);

  if (habit === undefined) return null;
  if (id !== null && habit === null) return <NotFound />;
  const initial: HabitInput = habit ?? {
    name: '',
    icon: HABIT_ICONS[0].name,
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
  const toggleDay = (index: number) =>
    update({
      weekdays: [...form.weekdays].map((flag, i) => (i === index ? (flag === '1' ? '0' : '1') : flag)).join(''),
    });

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
        <View style={styles.days}>
          {WEEKDAY_INITIALS.map((initialLetter, index) => {
            const active = form.weekdays[index] === '1';
            return (
              <Pressable
                key={index}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                accessibilityLabel={WEEKDAY_NAMES[index]}
                onPress={() => toggleDay(index)}
                style={[styles.day, active && { backgroundColor: form.color }]}>
                <AppText variant="label" style={{ color: active ? colors.onAccent : colors.textFaint }}>
                  {initialLetter}
                </AppText>
              </Pressable>
            );
          })}
        </View>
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
        <View style={styles.icons}>
          {HABIT_ICONS.map((icon) => {
            const active = form.icon === icon.name;
            return (
              <Pressable
                key={icon.name}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                accessibilityLabel={icon.label}
                onPress={() => update({ icon: icon.name })}
                style={styles.iconCell}>
                <View style={[styles.icon, active && { backgroundColor: tint(form.color, 0.2) }]}>
                  <Icon name={icon.icon} size={21} color={active ? form.color : colors.textMuted} />
                </View>
              </Pressable>
            );
          })}
        </View>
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

const styles = StyleSheet.create({
  days: { flexDirection: 'row', gap: 6, paddingHorizontal: gutter },
  day: {
    flex: 1,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  icons: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: gutter - 4 },
  iconCell: { width: `${100 / 6}%`, padding: 4 },
  icon: {
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
});
