import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { IconButton } from '@/components/Button';
import { DayDots } from '@/components/MonthGrid';
import { colors, gutter, radius, spacing } from '@/theme';
import { addDays, formatDayLong, formatMonth, monthOf, plural, startOfWeek, WEEKDAY_INITIALS, type DayKey } from '@/utils/dates';

import type { DayMarks } from './repository';

interface WeekHeaderProps {
  selected: DayKey;
  onSelect: (day: DayKey) => void;
}

/** Mois affiché et passage d'une semaine à l'autre. */
export function WeekHeader({ selected, onSelect }: WeekHeaderProps) {
  return (
    <View style={styles.header}>
      <AppText variant="heading" style={styles.month}>
        {formatMonth(monthOf(selected))}
      </AppText>
      <IconButton icon="chevron-left" label="Semaine précédente" onPress={() => onSelect(addDays(selected, -7))} />
      <IconButton icon="chevron-right" label="Semaine suivante" onPress={() => onSelect(addDays(selected, 7))} />
    </View>
  );
}

interface WeekStripProps {
  selected: DayKey;
  today: DayKey;
  marks: ReadonlyMap<DayKey, DayMarks>;
  onSelect: (day: DayKey) => void;
}

/** Les sept jours de la semaine affichée, avec le passage d'une semaine à l'autre. */
export function WeekStrip({ selected, today, marks, onSelect }: WeekStripProps) {
  const monday = startOfWeek(selected);
  return (
    <View style={styles.root}>
      <WeekHeader selected={selected} onSelect={onSelect} />
      <View style={styles.week}>
        {WEEKDAY_INITIALS.map((initial, index) => {
          const day = addDays(monday, index);
          const isSelected = day === selected;
          const mark = marks.get(day);
          const summary = [
            mark?.events ? plural(mark.events, 'événement') : '',
            mark?.tasks ? plural(mark.tasks, 'tâche') : '',
          ].filter(Boolean);
          return (
            <Pressable
              key={day}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={[formatDayLong(day), ...summary].join(', ')}
              onPress={() => onSelect(day)}
              style={styles.cell}>
              <AppText variant="caption" style={{ color: day === today ? colors.accent : colors.textFaint }}>
                {initial}
              </AppText>
              <View style={[styles.day, isSelected && styles.selected]}>
                <AppText
                  variant="heading"
                  tabular
                  maxFontSizeMultiplier={1.1}
                  style={{ color: isSelected ? colors.onAccent : day === today ? colors.accent : colors.text }}>
                  {Number(day.slice(8))}
                </AppText>
              </View>
              <DayDots mark={mark} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: gutter, paddingRight: spacing.sm },
  month: { flex: 1 },
  week: { flexDirection: 'row', paddingHorizontal: spacing.md },
  cell: { flex: 1, alignItems: 'center', gap: 3 },
  day: { width: 38, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  selected: { backgroundColor: colors.accentFill },
});
