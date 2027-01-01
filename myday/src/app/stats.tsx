import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BarChart } from '@/components/BarChart';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ProgressBar } from '@/components/Progress';
import { SectionTitle, StackScreen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { getFocusByProject, getHabitRates, getStats, type DayStats } from '@/features/stats/repository';
import { useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { colors, gutter, radius, spacing } from '@/theme';
import { addDays, formatDuration, plural } from '@/utils/dates';

const PERIODS = [
  { value: 7, label: '7 jours' },
  { value: 30, label: '30 jours' },
] as const;

type Metric = 'tasks' | 'focus' | 'habits';

const sum = (days: DayStats[], read: (day: DayStats) => number) => days.reduce((total, day) => total + read(day), 0);
const rate = (done: number, planned: number) => (planned === 0 ? 0 : (done / planned) * 100);
const countTasks = (value: number) => plural(value, 'tâche');
const percent = (value: number) => `${Math.round(value)} %`;

/** Comment lire chaque mesure : par jour, sur une période, et en texte. */
const METRICS: Record<
  Metric,
  {
    label: string;
    title: string;
    ofDay: (day: DayStats) => number;
    total: (days: DayStats[]) => number;
    format: (value: number) => string;
    short: (value: number) => string;
  }
> = {
  tasks: {
    label: 'Tâches',
    title: 'Tâches terminées',
    ofDay: (day) => day.tasksDone,
    total: (days) => sum(days, (day) => day.tasksDone),
    format: countTasks,
    short: String,
  },
  focus: {
    label: 'Focus',
    title: 'Temps de Focus',
    ofDay: (day) => day.focusSeconds,
    total: (days) => sum(days, (day) => day.focusSeconds),
    format: formatDuration,
    short: formatDuration,
  },
  habits: {
    label: 'Habitudes',
    title: 'Habitudes réussies',
    ofDay: (day) => rate(day.habitsDone, day.habitsPlanned),
    total: (days) =>
      rate(
        sum(days, (day) => day.habitsDone),
        sum(days, (day) => day.habitsPlanned),
      ),
    format: percent,
    short: percent,
  },
};

/** Évolution par rapport à la période précédente, ou null s'il n'y a rien à comparer. */
function compare(metric: Metric, current: number, previous: number): string | null {
  if (previous === 0) return null;
  const change = metric === 'habits' ? current - previous : ((current - previous) / previous) * 100;
  const rounded = Math.round(change);
  if (rounded === 0) return 'stable';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)}${metric === 'habits' ? ' pts' : ' %'}`;
}

export default function StatsScreen() {
  const today = useToday();
  const [period, setPeriod] = useState<7 | 30>(7);
  const [metric, setMetric] = useState<Metric>('tasks');
  // Deux périodes de suite : la seconde moitié est affichée, la première sert de comparaison.
  const stats = useQuery(getStats, today, period * 2);
  const projects = useQuery(getFocusByProject, addDays(today, 1 - period), today);
  const habits = useQuery(getHabitRates, today, period);
  if (!stats || !projects || !habits) return null;

  const current = stats.slice(-period);
  const previous = stats.slice(0, -period);
  const isEmpty = (Object.keys(METRICS) as Metric[]).every((key) => METRICS[key].total(current) === 0);
  const hasPrevious = (Object.keys(METRICS) as Metric[]).some((key) => METRICS[key].total(previous) > 0);
  const chosen = METRICS[metric];
  const best = current.reduce((top, day) => (chosen.ofDay(day) > chosen.ofDay(top) ? day : top));
  const total = chosen.total(current);
  const longest = Math.max(...projects.map((project) => project.seconds), 1);

  return (
    <StackScreen>
      <View style={styles.period}>
        <Segmented options={PERIODS} value={period} onChange={setPeriod} />
      </View>
      {isEmpty ? (
        <EmptyState
          icon="chart-no-axes-column"
          title="Pas encore de données"
          message="Termine une tâche, coche une habitude ou fais une session Focus."
        />
      ) : (
        <>
          <View style={styles.metrics}>
            {(Object.keys(METRICS) as Metric[]).map((key) => {
              const item = METRICS[key];
              const value = item.total(current);
              const change = compare(key, value, item.total(previous));
              const selected = key === metric;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${item.title} : ${item.format(value)}${change ? `, ${change}` : ''}`}
                  onPress={() => setMetric(key)}
                  style={[styles.metric, selected && styles.metricSelected]}
                >
                  <AppText variant="caption" style={{ color: selected ? colors.accent : colors.textMuted }}>
                    {item.label}
                  </AppText>
                  <AppText variant="heading" tabular numberOfLines={1} adjustsFontSizeToFit style={styles.metricValue}>
                    {item.short(value)}
                  </AppText>
                  <AppText variant="caption" tabular style={{ color: colors.textFaint }}>
                    {change ?? ' '}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <SectionTitle title={chosen.title} />
          <Card style={styles.chart}>
            <BarChart
              key={`${metric}-${period}`}
              summary={
                total === 0
                  ? 'Rien sur cette période'
                  : metric === 'habits'
                    ? `${percent(total)} en moyenne`
                    : `Meilleur jour : ${chosen.format(chosen.ofDay(best))}`
              }
              data={current.map((day) => ({ day: day.day, value: chosen.ofDay(day) }))}
              formatValue={chosen.format}
              today={today}
            />
          </Card>
          {hasPrevious && (
            <AppText variant="caption" style={styles.note}>
              Évolutions par rapport aux {period} jours précédents.
            </AppText>
          )}
          {projects.length > 0 && (
            <>
              <SectionTitle title="Focus par projet" />
              <Card style={styles.gauges}>
                {projects.map((project, index) => (
                  <Gauge
                    key={index}
                    label={project.name}
                    value={formatDuration(project.seconds)}
                    progress={project.seconds / longest}
                    color={project.color}
                  />
                ))}
              </Card>
            </>
          )}
          {habits.length > 0 && (
            <>
              <SectionTitle title="Réussite par habitude" />
              <Card style={styles.gauges}>
                {habits.map((habit) => (
                  <Gauge
                    key={habit.id}
                    label={habit.name}
                    value={`${habit.done}/${habit.planned}`}
                    progress={habit.done / habit.planned}
                    color={habit.color}
                  />
                ))}
              </Card>
            </>
          )}
        </>
      )}
    </StackScreen>
  );
}

function Gauge({ label, value, progress, color }: { label: string; value: string; progress: number; color: string }) {
  return (
    <View style={styles.gauge} accessible accessibilityLabel={`${label} : ${value}`}>
      <View style={styles.gaugeText}>
        <AppText variant="label" numberOfLines={1} style={styles.flex}>
          {label}
        </AppText>
        <AppText variant="label" muted tabular>
          {value}
        </AppText>
      </View>
      <ProgressBar progress={progress} color={color} height={5} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  period: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
  metrics: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  metric: {
    flex: 1,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.card,
  },
  metricSelected: { backgroundColor: colors.accentSoft, borderColor: colors.accentFill },
  metricValue: { fontSize: 21, lineHeight: 28, letterSpacing: -0.4 },
  note: { paddingHorizontal: gutter, paddingTop: spacing.sm, color: colors.textFaint },
  chart: { paddingHorizontal: 0 },
  gauges: { gap: spacing.lg },
  gauge: { gap: spacing.sm },
  gaugeText: { flexDirection: 'row', gap: spacing.md },
});
