import { Alert } from 'react-native';

import { requestNotificationPermission } from '@/services/notifications';

import { ChipGroup } from './Chip';
import { Field } from './Form';

const OPTIONS = [
  { value: null, label: 'Aucun' },
  { value: 0, label: "À l'heure" },
  { value: 10, label: '10 min avant' },
  { value: 30, label: '30 min avant' },
  { value: 60, label: '1 h avant' },
  { value: 1440, label: 'La veille' },
];

/** Demande l'autorisation Android et prévient si les notifications sont bloquées. */
export async function askForReminders(): Promise<void> {
  if ((await requestNotificationPermission()) === 'denied') {
    Alert.alert(
      'Notifications bloquées',
      "Le rappel sera enregistré, mais Android ne l'affichera pas tant que les notifications de MyDay sont bloquées. Tu peux les autoriser depuis Accueil > Réglages.",
    );
  }
}

interface ReminderFieldProps {
  value: number | null;
  onChange: (minutes: number | null) => void;
}

export function ReminderField({ value, onChange }: ReminderFieldProps) {
  return (
    <Field label="Rappel">
      <ChipGroup
        options={OPTIONS}
        value={value}
        onChange={(minutes) => {
          onChange(minutes);
          if (minutes !== null) void askForReminders();
        }}
      />
    </Field>
  );
}
