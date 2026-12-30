import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BarChart } from '@/components/BarChart';
import { IconButton } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { colors, spacing } from '@/theme';
import { addDays, formatDayShort, formatDuration, plural, startOfWeek, type DayKey } from '@/utils/dates';

import { getFirstFocusDay, getFocusDays, totalFocus, type FocusTotal } from './repository';

const sessionsText = (total: FocusTotal) => (total.sessions === 0 ? 'Aucune session' : plural(total.sessions, 'session'));

function Total({ label, total }: { label: string; total: FocusTotal }) {
  return (
    <View style={styles.flex} accessible accessibilityLabel={`${label} : ${formatDuration(total.seconds)}, ${sessionsText(total)}`}>
      <AppText variant="caption" muted>
        {label}
      </AppText>
      <AppText variant="figure" tabular numberOfLines={1} adjustsFontSizeToFit>
        {formatDuration(total.seconds)}
      </AppText>
      <AppText variant="caption" muted>
        {sessionsText(total)}
      </AppText>
    </View>
  );
}

function Totals({ today }: { today: DayKey }) {
  const monday = startOfWeek(today);
  const week = useQuery(getFocusDays, monday, addDays(monday, 6));
  if (!week) return null;
  return (
    <>
      <Total label="Aujourd’hui" total={totalFocus(week.filter((day) => day.day === today))} />
      <View style={styles.divider} />
      <Total label="Cette semaine" total={totalFocus(week)} />
    </>
  );
}

/** Résumé du jour et de la semaine, sur l'écran Focus ; ouvre l'historique. */
export function FocusSummaryCard() {
  const router = useRouter();
  const today = useToday();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Statistiques et historique Focus"
      onPress={() => router.push('/focus-history')}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Card style={styles.row}>
        <Totals today={today} />
        <Icon name="chevron-right" size={18} color={colors.textFaint} />
      </Card>
    </Pressable>
  );
}

/** Écart avec la semaine précédente, en temps ; null si rien à comparer. */
function compare(current: number, previous: number): string | null {
  if (previous === 0) return null;
  const minutes = Math.round((current - previous) / 60);
  if (minutes === 0) return 'Autant que la semaine précédente';
  return `${formatDuration(Math.abs(minutes) * 60)} de ${minutes > 0 ? 'plus' : 'moins'} que la semaine précédente`;
}

/** Statistiques du jour, de la semaine, et détail de n'importe quelle semaine passée. */
export function FocusStats() {
  const today = useToday();
  const [offset, setOffset] = useState(0);
  const monday = addDays(startOfWeek(today), offset * 7);
  const days = useQuery(getFocusDays, addDays(monday, -7), addDays(monday, 6));
  const first = useQuery(getFirstFocusDay);
  if (!days) return null;
  const previous = totalFocus(days.slice(0, 7));
  // La requête d'une autre semaine peut encore être affichée un instant : les barres suivent les données reçues.
  const week = days.slice(7);
  const total = totalFocus(week);
  // La comparaison avec une semaine complète n'a de sens qu'une fois la semaine finie.
  const change = offset < 0 ? compare(total.seconds, previous.seconds) : null;

  return (
    <View style={styles.stats}>
      <Card style={styles.row}>
        <Totals today={today} />
      </Card>
      <Card style={styles.week}>
        <View style={styles.weekHeader}>
          <IconButton
            icon="chevron-left"
            label="Semaine précédente"
            disabled={!first || first >= monday}
            onPress={() => setOffset(offset - 1)}
          />
          <AppText variant="heading" style={styles.weekTitle}>
            {offset === 0 ? 'Cette semaine' : `Semaine du ${formatDayShort(monday, today)}`}
          </AppText>
          <IconButton
            icon="chevron-right"
            label="Semaine suivante"
            disabled={offset === 0}
            onPress={() => setOffset(offset + 1)}
          />
        </View>
        <BarChart
          key={monday}
          summary={
            total.sessions === 0
              ? offset === 0 ? 'Aucune session cette semaine' : 'Aucune session cette semaine-là'
              : `${formatDuration(total.seconds)} en ${sessionsText(total)}, ${formatDuration(total.seconds / total.activeDays)} par jour actif`
          }
          data={week.map((day) => ({ day: day.day, value: day.seconds }))}
          formatValue={formatDuration}
          today={today}
        />
        {change && (
          <AppText variant="caption" muted style={styles.change}>
            {change}
          </AppText>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  divider: { width: 1, alignSelf: 'stretch', backgroundColor: colors.outline },
  stats: { gap: spacing.md, paddingTop: spacing.sm },
  week: { gap: spacing.sm, paddingHorizontal: 0, paddingTop: spacing.xs },
  weekHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.xs },
  weekTitle: { flex: 1, textAlign: 'center' },
  change: { paddingHorizontal: spacing.lg },
});
