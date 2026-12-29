// Aperçu web de développement : le sélecteur Android natif y est remplacé par celui du navigateur.
import { colors, radius } from '@/theme';

import type { DateTimeFieldProps } from './DateTimeFields';

function BrowserField({ type, label, value, onChange, onClear }: DateTimeFieldProps & { type: 'date' | 'time' }) {
  return (
    <input
      type={type}
      aria-label={label}
      value={value ?? ''}
      onChange={(event) => (event.target.value ? onChange(event.target.value) : onClear?.())}
      style={{
        minHeight: 48,
        padding: '0 12px',
        fontSize: 16,
        color: colors.text,
        colorScheme: 'dark',
        backgroundColor: colors.card,
        border: `1px solid ${colors.border}`,
        borderRadius: radius.md,
      }}
    />
  );
}

export const DateField = (props: DateTimeFieldProps) => <BrowserField type="date" {...props} />;
export const TimeField = (props: DateTimeFieldProps) => <BrowserField type="time" {...props} />;
