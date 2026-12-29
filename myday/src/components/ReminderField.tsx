import { useState } from 'react';

import { isPast } from '@/features/tasks/quickParse';
import { requestNotificationPermission } from '@/services/notifications';
import { colors } from '@/theme';
import type { DayKey } from '@/utils/dates';

import { PropertyRow } from './ListRow';
import { showToast } from './Overlays';
import { OptionSheet } from './Sheet';

export const REMINDER_OPTIONS = [
  { value: null, label: 'Aucun rappel' },
  { value: 0, label: "À l'heure prévue" },
  { value: 10, label: '10 min avant' },
  { value: 30, label: '30 min avant' },
  { value: 60, label: '1 h avant' },
  { value: 1440, label: 'La veille' },
];

export const reminderLabel = (minutes: number | null) =>
  minutes === null ? null : (REMINDER_OPTIONS.find((option) => option.value === minutes)?.label ?? `${minutes} min avant`);

/** Demande l'autorisation Android et prévient si les notifications sont bloquées. */
export async function askForReminders(): Promise<void> {
  if ((await requestNotificationPermission()) === 'denied') {
    showToast({ tone: 'error', text: 'Notifications bloquées par Android. Autorise-les depuis Accueil > Réglages.' });
  }
}

interface ReminderFieldProps {
  value: number | null;
  onChange: (minutes: number | null) => void;
  /** Moment prévu, pour prévenir si le rappel est déjà passé. */
  day: DayKey;
  time: string;
}

export function ReminderField({ value, onChange, day, time }: ReminderFieldProps) {
  const [open, setOpen] = useState(false);
  // Repère pris à l'ouverture : la précision à la minute suffit pour cet avertissement.
  const [now] = useState(() => Date.now());
  const past = value !== null && isPast(day, time, value, now);
  return (
    <>
      <PropertyRow
        icon="bell"
        label="Rappel"
        value={past ? `${reminderLabel(value)} (passé)` : reminderLabel(value)}
        valueColor={past ? colors.warning : undefined}
        onPress={() => setOpen(true)}
      />
      <OptionSheet
        visible={open}
        onClose={() => setOpen(false)}
        title="Rappel"
        options={REMINDER_OPTIONS}
        value={value}
        onSelect={(minutes) => {
          onChange(minutes);
          if (minutes !== null) void askForReminders();
        }}
      />
    </>
  );
}
