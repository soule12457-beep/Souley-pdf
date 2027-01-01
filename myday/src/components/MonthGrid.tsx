import { Pressable, StyleSheet, View } from 'react-native';

import type { DayMarks } from '@/features/agenda/repository';
import { colors, eventTone, radius } from '@/theme';
import {
  addMonths, formatDayLong, formatMonth, monthGrid, monthOf, plural, WEEKDAY_INITIALS, type DayKey,
} from '@/utils/dates';

import { AppText } from './AppText';
import { IconButton } from './Button';

interface MonthGridProps {
  month: string;
  today: DayKey;
  selected?: DayKey | null;
  onChangeMonth: (month: string) => void;
  onSelect: (day: DayKey) => void;
  marks?: ReadonlyMap<DayKey, DayMarks>;
  /** Jours pleins, par exemple ceux où une habitude est faite. */
  filled?: ReadonlySet<DayKey>;
  fillColor?: string;
  /** Les jours suivants ne sont pas sélectionnables. */
  lastDay?: DayKey;
}

export function MonthGrid({
  month, today, selected, onChangeMonth, onSelect, marks, filled, fillColor = colors.accentFill, lastDay,
}: MonthGridProps) {
  return (
    <View>
      <View style={styles.header}>
        <AppText variant="heading" style={styles.month}>
          {formatMonth(month)}
        </AppText>
        <IconButton icon="chevron-left" label="Mois précédent" onPress={() => onChangeMonth(addMonths(month, -1))} />
        <IconButton
          icon="chevron-right"
          label="Mois suivant"
          disabled={lastDay !== undefined && month >= monthOf(lastDay)}
          onPress={() => onChangeMonth(addMonths(month, 1))}
        />
      </View>
      <View style={styles.week} importantForAccessibility="no-hide-descendants" aria-hidden>
        {WEEKDAY_INITIALS.map((initial, index) => (
          <AppText key={index} variant="caption" style={styles.initial}>
            {initial}
          </AppText>
        ))}
      </View>
      {monthGrid(month).map((week) => (
        <View key={week[0]} style={styles.week}>
          {week.map((day) => {
            const isSelected = day === selected;
            const isFilled = filled?.has(day) ?? false;
            const disabled = lastDay !== undefined && day > lastDay;
            const outside = monthOf(day) !== month;
            const mark = marks?.get(day);
            const summary = [
              mark?.events ? plural(mark.events, 'événement') : '',
              mark?.tasks ? plural(mark.tasks, 'tâche') : '',
              isFilled ? 'fait' : '',
            ].filter(Boolean);
            return (
              <Pressable
                key={day}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected, disabled }}
                accessibilityLabel={[formatDayLong(day), ...summary].join(', ')}
                disabled={disabled}
                onPress={() => onSelect(day)}
                style={styles.cell}>
                <View
                  style={[
                    styles.day,
                    isFilled && { backgroundColor: fillColor },
                    isSelected && styles.selected,
                    outside && isFilled && styles.outside,
                  ]}>
                  <AppText
                    variant="label"
                    tabular
                    maxFontSizeMultiplier={1.1}
                    style={{
                      color:
                        isSelected || isFilled ? colors.onAccent
                        : disabled || outside ? colors.borderStrong
                        : day === today ? colors.accent
                        : colors.text,
                    }}>
                    {Number(day.slice(8))}
                  </AppText>
                </View>
                {marks && <DayDots mark={mark} />}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const MAX_DOTS = 3;

/** Points pleins : couleurs des événements. Point creux : tâche à faire. */
export function DayDots({ mark }: { mark?: DayMarks }) {
  return (
    <View style={styles.dots}>
      {mark?.tones.slice(0, MAX_DOTS).map((tone) => (
        <View key={tone} style={[styles.eventDot, { backgroundColor: eventTone(tone).main }]} />
      ))}
      {!!mark?.tasks && <View style={styles.taskDot} />}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 10 },
  month: { flex: 1 },
  week: { flexDirection: 'row' },
  initial: { flex: 1, paddingBottom: 4, textAlign: 'center', color: colors.textFaint },
  cell: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  day: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  selected: { backgroundColor: colors.accentFill },
  outside: { opacity: 0.4 },
  dots: { height: 6, flexDirection: 'row', alignItems: 'center', gap: 3 },
  eventDot: { width: 5, height: 5, borderRadius: radius.full },
  taskDot: { width: 5, height: 5, borderRadius: radius.full, borderWidth: 1, borderColor: colors.textMuted },
});
