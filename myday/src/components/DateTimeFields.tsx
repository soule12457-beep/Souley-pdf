import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import { capitalize, formatDayLong, fromDayKey, toDayKey, toTimeKey } from '@/utils/dates';

import { PickerButton } from './PickerButton';

export interface DateTimeFieldProps {
  label: string;
  value: string | null;
  onChange: (value: string) => void;
  /** Absent si la valeur est obligatoire. */
  onClear?: () => void;
}

export function DateField({ label, value, onChange, onClear }: DateTimeFieldProps) {
  const open = () =>
    DateTimePickerAndroid.open({
      mode: 'date',
      value: value ? fromDayKey(value) : new Date(),
      firstDayOfWeek: 1,
      onValueChange: (_event, date) => onChange(toDayKey(date)),
    });
  return (
    <PickerButton
      icon="calendar-outline"
      label={label}
      value={value && `${capitalize(formatDayLong(value))} ${value.slice(0, 4)}`}
      placeholder="Aucune date"
      onPress={open}
      onClear={onClear}
    />
  );
}

export function TimeField({ label, value, onChange, onClear }: DateTimeFieldProps) {
  const open = () =>
    DateTimePickerAndroid.open({
      mode: 'time',
      is24Hour: true,
      value: value ? fromDayKey(toDayKey(new Date()), value) : new Date(),
      onValueChange: (_event, date) => onChange(toTimeKey(date)),
    });
  return (
    <PickerButton
      icon="time-outline"
      label={label}
      value={value}
      placeholder="Aucune heure"
      onPress={open}
      onClear={onClear}
    />
  );
}
