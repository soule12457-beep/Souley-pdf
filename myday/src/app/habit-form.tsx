import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import type { IconName } from '@/components/Button';
import { TimeField } from '@/components/DateTimeFields';
import { ColorField, Field, FormScreen, TextField } from '@/components/Form';
import { NotFound } from '@/components/NotFound';
import { askForReminders } from '@/components/ReminderField';
import { deleteHabit, getHabit, saveHabit, type HabitInput } from '@/features/habits/repository';
import { useQuery } from '@/hooks/useData';
import { useFormActions } from '@/hooks/useFormActions';
import { colors, defaultItemColor, radius, spacing } from '@/theme';
import { confirmDelete } from '@/utils/confirm';
import { toDayKey, WEEKDAY_INITIALS, WEEKDAY_NAMES } from '@/utils/dates';

const ICONS = [
  { name: 'star', label: 'Étoile' },
  { name: 'book', label: 'Lecture' },
  { name: 'barbell', label: 'Sport' },
  { name: 'walk', label: 'Marche' },
  { name: 'water', label: 'Eau' },
  { name: 'nutrition', label: 'Alimentation' },
  { name: 'bed', label: 'Sommeil' },
  { name: 'leaf', label: 'Détente' },
  { name: 'school', label: 'Étude' },
  { name: 'musical-notes', label: 'Musique' },
  { name: 'wallet', label: 'Budget' },
  { name: 'heart', label: 'Bien-être' },
] satisfies { name: IconName; label: string }[];

export default function HabitFormScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ? Number(params.id) : null;
  const habit = useQuery(getHabit, id ?? -1);

  if (habit === undefined) return null;
  if (id !== null && habit === null) return <NotFound />;
  const initial: HabitInput = habit ?? {
    name: '',
    icon: ICONS[0]!.name,
    color: defaultItemColor,
    weekdays: '1111111',
    reminder_time: null,
  };
  return <HabitForm id={id} initial={initial} />;
}

function HabitForm({ id, initial }: { id: number | null; initial: HabitInput }) {
  const { busy, submit } = useFormActions();
  const [form, setForm] = useState(initial);
  const update = (changes: Partial<HabitInput>) => setForm((current) => ({ ...current, ...changes }));
  const hasDays = form.weekdays.includes('1');
  const toggleDay = (index: number) =>
    update({
      weekdays: [...form.weekdays].map((flag, i) => (i === index ? (flag === '1' ? '0' : '1') : flag)).join(''),
    });

  return (
    <FormScreen
      canSave={!busy && form.name.trim() !== '' && hasDays}
      onSave={() => submit((db) => saveHabit(db, id, form, toDayKey(new Date()), Date.now()))}
      onDelete={
        id === null
          ? undefined
          : () =>
              confirmDelete('Supprimer cette habitude ?', 'Tout son historique sera aussi supprimé.', () => {
                void submit((db) => deleteHabit(db, id));
              })
      }>
      <TextField
        label="Nom"
        placeholder="Exemple : lire 20 minutes"
        autoFocus={id === null}
        maxLength={100}
        value={form.name}
        onChangeText={(name) => update({ name })}
      />
      <Field label="Jours prévus" hint={hasDays ? undefined : 'Choisis au moins un jour.'}>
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
                style={[styles.day, active && styles.selected]}>
                <AppText variant="label" muted={!active} style={active && styles.selectedText}>
                  {initialLetter}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </Field>
      <Field label="Rappel" hint="Une notification à cette heure, les jours prévus.">
        <TimeField
          label="Heure du rappel"
          value={form.reminder_time}
          onChange={(reminder_time) => {
            update({ reminder_time });
            void askForReminders();
          }}
          onClear={() => update({ reminder_time: null })}
        />
      </Field>
      <Field label="Icône">
        <View style={styles.icons}>
          {ICONS.map((icon) => {
            const active = form.icon === icon.name;
            return (
              <Pressable
                key={icon.name}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                accessibilityLabel={icon.label}
                onPress={() => update({ icon: icon.name })}
                style={[styles.icon, active && styles.selected]}>
                <Ionicons name={icon.name} size={22} color={active ? form.color : colors.textMuted} />
              </Pressable>
            );
          })}
        </View>
      </Field>
      <ColorField value={form.color} onChange={(color) => update({ color })} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row', gap: 6 },
  day: {
    flex: 1,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: colors.cardRaised,
  },
  selected: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  selectedText: { color: colors.accent },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  icon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: colors.cardRaised,
  },
});
