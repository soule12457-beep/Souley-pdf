import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';
import { formatDayShort, WEEKDAY_INITIALS, weekdayIndex, type DayKey } from '@/utils/dates';

import { AppText } from './AppText';
import { Card } from './Card';

interface BarChartProps {
  title: string;
  /** Résumé de la période, affiché tant qu'aucun jour n'est sélectionné. */
  summary: string;
  data: { day: DayKey; value: number }[];
  formatValue: (value: number) => string;
  today: DayKey;
}

const HEIGHT = 96;

/** Une barre par jour. Toucher une barre affiche sa valeur exacte. */
export function BarChart({ title, summary, data, formatValue, today }: BarChartProps) {
  const [selectedDay, setSelectedDay] = useState<DayKey | null>(null);
  const selected = data.find((item) => item.day === selectedDay);
  const max = Math.max(...data.map((item) => item.value), 0);
  const showInitials = data.length <= 7;

  return (
    <Card style={styles.card}>
      <View>
        <AppText variant="label" muted>
          {title}
        </AppText>
        <AppText variant="heading">
          {selected ? `${formatDayShort(selected.day, today)} : ${formatValue(selected.value)}` : summary}
        </AppText>
      </View>
      <View style={styles.plot}>
        {data.map((item) => (
          <Pressable
            key={item.day}
            accessibilityRole="button"
            accessibilityLabel={`${formatDayShort(item.day, today)} : ${formatValue(item.value)}`}
            onPress={() => setSelectedDay(item.day === selectedDay ? null : item.day)}
            style={styles.column}>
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
      <View style={styles.axis}>
        {showInitials ? (
          data.map((item) => (
            <AppText key={item.day} variant="caption" muted style={styles.initial}>
              {WEEKDAY_INITIALS[weekdayIndex(item.day)]}
            </AppText>
          ))
        ) : (
          <>
            <AppText variant="caption" muted>
              {formatDayShort(data[0]!.day, today)}
            </AppText>
            <AppText variant="caption" muted>
              {"Aujourd'hui"}
            </AppText>
          </>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  plot: {
    height: HEIGHT,
    flexDirection: 'row',
    gap: 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  column: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '100%', maxWidth: 24, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: colors.accent },
  visibleBar: { minHeight: 3 },
  dimmed: { opacity: 0.4 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', gap: 2, marginTop: -spacing.xs },
  initial: { flex: 1, textAlign: 'center' },
});
