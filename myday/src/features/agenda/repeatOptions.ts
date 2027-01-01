import { onlyDay, REPEAT_LABELS, repeatOnDays, type Repeat } from '@/utils/recurrence';
import type { DayKey } from '@/utils/dates';

const CUSTOM = 'days';

/** Répétitions d'un événement ; « Certains jours » ouvre ensuite le choix des jours. */
export const EVENT_REPEAT_OPTIONS = [
  { value: null, label: 'Ne pas répéter' },
  { value: 'daily', label: REPEAT_LABELS.daily },
  { value: 'weekdays', label: REPEAT_LABELS.weekdays },
  { value: CUSTOM, label: 'Certains jours de la semaine' },
  { value: 'weekly', label: REPEAT_LABELS.weekly },
  { value: 'monthly', label: REPEAT_LABELS.monthly },
  { value: 'yearly', label: REPEAT_LABELS.yearly },
] as const;

type RepeatOption = (typeof EVENT_REPEAT_OPTIONS)[number]['value'];

/** Ligne à cocher dans la liste. */
export const optionOf = (repeat: Repeat | null): RepeatOption =>
  repeat?.startsWith('days:') ? CUSTOM : (repeat as RepeatOption);

/** Répétition choisie ; les jours commencent avec celui de l'événement. */
export function repeatFrom(option: RepeatOption, day: DayKey, current: Repeat | null): Repeat | null {
  if (option !== CUSTOM) return option;
  return current?.startsWith('days:') ? current : repeatOnDays(onlyDay(day));
}
