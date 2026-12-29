import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { IconButton } from '@/components/Button';
import { Card } from '@/components/Card';
import { useQuery } from '@/hooks/useData';
import { colors, radius, spacing } from '@/theme';
import { addMonths, formatDayLong, formatMonth, monthGrid, monthOf, WEEKDAY_INITIALS, type DayKey } from '@/utils/dates';

import { listDayMarks } from './repository';

interface MonthCalendarProps {
  month: string;
  selected: DayKey;
  today: DayKey;
  onChangeMonth: (month: string) => void;
  onSelect: (day: DayKey) => void;
}

export function MonthCalendar({ month, selected, today, onChangeMonth, onSelect }: MonthCalendarProps) {
  const weeks = monthGrid(month);
  const marks = useQuery(listDayMarks, weeks[0]![0]!, weeks.at(-1)![6]!);
  const marksByDay = new Map(marks?.map((mark) => [mark.day, mark]));

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <IconButton icon="chevron-back" label="Mois précédent" onPress={() => onChangeMonth(addMonths(month, -1))} />
        <AppText variant="heading" style={styles.month}>
          {formatMonth(month)}
        </AppText>
        <IconButton icon="chevron-forward" label="Mois suivant" onPress={() => onChangeMonth(addMonths(month, 1))} />
      </View>
      <View style={styles.week} importantForAccessibility="no-hide-descendants">
        {WEEKDAY_INITIALS.map((initial, index) => (
          <AppText key={index} variant="caption" muted style={styles.initial}>
            {initial}
          </AppText>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={styles.week}>
          {week.map((day) => {
            const isSelected = day === selected;
            const mark = marksByDay.get(day);
            const summary = [
              mark?.events ? `${mark.events} événement(s)` : '',
              mark?.tasks ? `${mark.tasks} tâche(s)` : '',
            ].filter(Boolean);
            return (
              <Pressable
                key={day}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={[formatDayLong(day), ...summary].join(', ')}
                onPress={() => onSelect(day)}
                style={styles.cell}>
                <View style={[styles.day, day === today && styles.today, isSelected && styles.selected]}>
                  <AppText
                    maxFontSizeMultiplier={1.2}
                    muted={monthOf(day) !== month}
                    style={isSelected && styles.selectedText}>
                    {Number(day.slice(8))}
                  </AppText>
                </View>
                <View style={styles.marks}>
                  {!!mark?.events && <View style={styles.eventMark} />}
                  {!!mark?.tasks && <View style={styles.taskMark} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={styles.legend}>
        <View style={styles.eventMark} />
        <AppText variant="caption" muted>
          Événement
        </AppText>
        <View style={[styles.taskMark, styles.legendGap]} />
        <AppText variant="caption" muted>
          Tâche à faire
        </AppText>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center' },
  month: { flex: 1, textAlign: 'center' },
  week: { flexDirection: 'row' },
  initial: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  day: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  today: { borderColor: colors.accent },
  selected: { backgroundColor: colors.accent },
  selectedText: { color: colors.onAccent, fontWeight: '700' },
  marks: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 8 },
  eventMark: { width: 6, height: 6, borderRadius: radius.full, backgroundColor: colors.accent },
  taskMark: { width: 6, height: 6, borderRadius: radius.full, borderWidth: 1.5, borderColor: colors.textMuted },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: spacing.sm },
  legendGap: { marginLeft: spacing.md },
});
