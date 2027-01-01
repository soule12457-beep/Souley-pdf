import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import type { DayStats } from '@/features/stats/repository';
import { colors, spacing } from '@/theme';
import { formatDuration, plural, WEEKDAY_INITIALS, weekdayIndex, type DayKey } from '@/utils/dates';

const BAR_HEIGHT = 44;

/** Semaine en cours, du lundi au dimanche ; ouvre les statistiques. */
export function WeekCard({ days, today }: { days: DayStats[]; today: DayKey }) {
  const router = useRouter();
  const tasks = days.reduce((total, day) => total + day.tasksDone, 0);
  const focus = days.reduce((total, day) => total + day.focusSeconds, 0);
  const max = Math.max(1, ...days.map((day) => day.tasksDone));
  const summary = `${plural(tasks, 'tâche terminée', 'tâches terminées')} et ${formatDuration(focus)} de Focus`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Statistiques : ${summary} cette semaine`}
      onPress={() => router.push('/stats')}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Card style={styles.card}>
        <View style={styles.text}>
          <AppText variant="figure" tabular>
            {tasks}
          </AppText>
          <AppText variant="caption" muted>
            {plural(tasks, 'tâche terminée', 'tâches terminées').replace(/^\d+ /, '')}
          </AppText>
          <View style={styles.focus}>
            <Icon name="timer" size={14} color={colors.accent} />
            <AppText variant="caption" muted tabular numberOfLines={1}>
              {formatDuration(focus)}
            </AppText>
          </View>
        </View>
        <View style={styles.chart}>
          {days.map((day) => (
            <View key={day.day} style={styles.column}>
              <View style={styles.track}>
                <View
                  style={[
                    styles.bar,
                    { height: (day.tasksDone / max) * BAR_HEIGHT },
                    day.day === today && { backgroundColor: colors.accent },
                  ]}
                />
              </View>
              <AppText variant="caption" style={{ color: day.day === today ? colors.accent : colors.textFaint }}>
                {WEEKDAY_INITIALS[weekdayIndex(day.day)]}
              </AppText>
            </View>
          ))}
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  text: { flex: 1 },
  focus: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.sm },
  chart: { width: '58%', flexDirection: 'row', gap: 6 },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  track: {
    height: BAR_HEIGHT,
    alignSelf: 'stretch',
    justifyContent: 'flex-end',
    borderRadius: 5,
    backgroundColor: colors.cardRaised,
    overflow: 'hidden',
  },
  bar: { borderRadius: 5, backgroundColor: '#5D5296' },
});
