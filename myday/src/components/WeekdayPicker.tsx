import { Pressable, StyleSheet, View } from 'react-native';

import { hapticSelect } from '@/services/haptics';
import { colors, gutter, radius } from '@/theme';
import { WEEKDAY_INITIALS, WEEKDAY_NAMES } from '@/utils/dates';

import { AppText } from './AppText';

interface WeekdayPickerProps {
  /** '1010000' : lundi et mercredi. */
  value: string;
  onChange: (days: string) => void;
  color?: string;
}

/** Jours de la semaine à cocher, du lundi au dimanche. */
export function WeekdayPicker({ value, onChange, color = colors.accentFill }: WeekdayPickerProps) {
  const toggle = (index: number) =>
    onChange([...value].map((flag, i) => (i === index ? (flag === '1' ? '0' : '1') : flag)).join(''));
  return (
    <View style={styles.days}>
      {WEEKDAY_INITIALS.map((initial, index) => {
        const active = value[index] === '1';
        return (
          <Pressable
            key={index}
            accessibilityRole="checkbox"
            aria-checked={active}
            accessibilityLabel={WEEKDAY_NAMES[index]}
            onPress={() => {
              hapticSelect();
              toggle(index);
            }}
            style={[styles.day, active && { backgroundColor: color }]}>
            <AppText variant="label" style={{ color: active ? colors.onAccent : colors.textFaint }}>
              {initial}
            </AppText>
          </Pressable>
        );
      })}
    </View>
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
});
