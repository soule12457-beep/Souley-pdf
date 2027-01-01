import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { nextMonday, nextWeekend } from '@/features/tasks/quickParse';
import { useToday } from '@/hooks/useToday';
import { colors, radius, spacing } from '@/theme';
import { addDays, formatDayLong, monthOf, type DayKey } from '@/utils/dates';

import { AppText } from './AppText';
import { Button } from './Button';
import { MonthGrid } from './MonthGrid';
import { Sheet } from './Sheet';

interface DateSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  value: DayKey | null;
  onChange: (day: DayKey) => void;
  /** Présent si la date est facultative. */
  onClear?: () => void;
}

/** Choix d'une date : raccourcis courants, puis calendrier. */
export function DateSheet({ visible, onClose, title = 'Date', ...picker }: DateSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <DatePicker onClose={onClose} {...picker} />
    </Sheet>
  );
}

function DatePicker({ value, onChange, onClear, onClose }: Omit<DateSheetProps, 'visible' | 'title'>) {
  const today = useToday();
  const [month, setMonth] = useState(monthOf(value ?? today));
  const pick = (day: DayKey) => {
    onClose();
    onChange(day);
  };
  const shortcuts = [
    { label: "Aujourd'hui", day: today },
    { label: 'Demain', day: addDays(today, 1) },
    { label: 'Ce week-end', day: nextWeekend(today) },
    { label: 'Lundi prochain', day: nextMonday(today) },
  ];
  return (
    <ScrollView bounces={false} contentContainerStyle={styles.content}>
      <View style={styles.shortcuts}>
        {shortcuts.map(({ label, day }) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => pick(day)}
            style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}>
            <AppText variant="label">{label}</AppText>
            <AppText variant="caption" muted numberOfLines={1}>
              {formatDayLong(day).replace(/^(...)\S* /, '$1. ')}
            </AppText>
          </Pressable>
        ))}
      </View>
      <MonthGrid month={month} today={today} selected={value} onChangeMonth={setMonth} onSelect={pick} />
      {onClear && value && (
        <Button
          variant="ghost"
          label="Retirer la date"
          onPress={() => {
            onClose();
            onClear();
          }}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm, paddingHorizontal: spacing.md },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingBottom: spacing.xs },
  shortcut: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.cardRaised,
  },
  pressed: { opacity: 0.7 },
});
