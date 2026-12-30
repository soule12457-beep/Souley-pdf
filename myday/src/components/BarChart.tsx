import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';
import { formatDayMedium, formatDayShort, WEEKDAY_INITIALS, weekdayIndex, type DayKey } from '@/utils/dates';

import { AppText } from './AppText';

interface BarChartProps {
  /** Résumé de la période, affiché tant qu'aucun jour n'est sélectionné. */
  summary: string;
  data: { day: DayKey; value: number }[];
  formatValue: (value: number) => string;
  today: DayKey;
}

const HEIGHT = 132;

/** Une barre par jour. Toucher une barre affiche sa valeur exacte. */
export function BarChart({ summary, data, formatValue, today }: BarChartProps) {
  const [selectedDay, setSelectedDay] = useState<DayKey | null>(null);
  const selected = data.find((item) => item.day === selectedDay);
  const max = Math.max(...data.map((item) => item.value), 0);
  const showInitials = data.length <= 7;

  return (
    <View style={styles.root}>
      <AppText variant="caption" muted accessibilityLiveRegion="polite">
        {selected ? `${formatDayMedium(selected.day, today)} : ${formatValue(selected.value)}` : summary}
      </AppText>
      <View style={[styles.plot, { gap: showInitials ? 10 : 2 }]}>
        {data.map((item) => (
          <Pressable
            key={item.day}
            accessibilityRole="button"
            accessibilityLabel={`${formatDayShort(item.day, today)} : ${formatValue(item.value)}`}
            onPress={() => setSelectedDay(item.day === selectedDay ? null : item.day)}
            style={styles.column}
          >
            <View
              style={[
                styles.bar,
                { height: max > 0 ? (item.value / max) * HEIGHT : 0 },
                item.value > 0 && styles.visibleBar,
                selected && selected.day !== item.day && styles.dimmed,
              ]}
            />
          </Pressable>
        ))}
      </View>
      <View style={[styles.axis, { gap: showInitials ? 10 : 2 }]}>
        {showInitials ? (
          data.map((item) => (
            <AppText
              key={item.day}
              variant="caption"
              style={[styles.initial, item.day === today && { color: colors.text }]}
            >
              {WEEKDAY_INITIALS[weekdayIndex(item.day)]}
            </AppText>
          ))
        ) : (
          <>
            <AppText variant="caption" style={styles.axisText}>
              {formatDayShort(data[0]!.day, today)}
            </AppText>
            <AppText variant="caption" style={styles.axisText}>
              {"Aujourd'hui"}
            </AppText>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 10, paddingHorizontal: spacing.lg },
  plot: { height: HEIGHT, flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border },
  column: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '100%', maxWidth: 24, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: colors.accent },
  visibleBar: { minHeight: 3 },
  dimmed: { opacity: 0.35 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  axisText: { color: colors.textFaint },
  initial: { flex: 1, textAlign: 'center', color: colors.textFaint },
});
