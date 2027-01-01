import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { HeroSurface } from '@/components/HeroSurface';
import { Icon, type IconName } from '@/components/Icon';
import { ProgressRing, toPercent } from '@/components/Progress';
import { colors, spacing } from '@/theme';
import { plural } from '@/utils/dates';

export interface DayMetric {
  icon: IconName;
  label: string;
  value: string;
  /** Objectif ou total, affiché en plus petit. */
  of?: string;
  onPress: () => void;
}

interface DaySummaryProps {
  done: number;
  total: number;
  /** Avancement réel, de 0 à `total` : les sous-tâches cochées font avancer leur tâche. */
  progress: number;
  subtasks: { done: number; total: number };
  metrics: DayMetric[];
}

function encourage(progress: number, done: number, total: number): string {
  if (total === 0) return 'Ajoute une tâche pour commencer';
  if (progress === 0) return 'Prêt à commencer ?';
  if (done === total) return 'Journée accomplie, bravo !';
  if (progress * 2 === total) return 'La moitié est faite';
  return progress * 2 > total ? 'Plus de la moitié est faite' : 'Belle avancée, continue';
}

/** Avancement de la journée : tâches, sous-tâches et habitudes réunies, puis le détail par module. */
export function DaySummary({ done, total, progress, subtasks, metrics }: DaySummaryProps) {
  const percent = toPercent(progress, total);
  const steps = `${subtasks.done} sur ${plural(subtasks.total, 'sous-tâche')}`;
  return (
    <HeroSurface>
      <View style={styles.top} accessible accessibilityLabel={`${percent} % de la journée, ${done} sur ${total} faits${subtasks.total > 0 ? `, ${steps}` : ''}`}>
        <ProgressRing size={88} strokeWidth={8} progress={total === 0 ? 0 : progress / total} trackColor="rgba(255, 255, 255, 0.09)">
          <AppText variant="section" tabular maxFontSizeMultiplier={1}>
            {percent} %
          </AppText>
        </ProgressRing>
        <View style={styles.text}>
          <AppText variant="label" style={styles.soft}>
            Progression du jour
          </AppText>
          <AppText variant="figure" tabular numberOfLines={1} adjustsFontSizeToFit>
            {total === 0 ? 'Rien de prévu' : `${done} sur ${total}`}
          </AppText>
          <AppText variant="caption" style={styles.soft}>
            {encourage(progress, done, total)}
          </AppText>
          {subtasks.total > 0 && (
            <View style={styles.steps}>
              <Icon name="list-todo" size={14} color={colors.accent} />
              <AppText variant="caption" tabular style={styles.soft}>
                {steps}
              </AppText>
            </View>
          )}
        </View>
      </View>
      <View style={styles.metrics}>
        {metrics.map((metric, index) => (
          <Fragment key={metric.label}>
            {index > 0 && <View style={styles.divider} />}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${metric.label} : ${metric.value}${metric.of ? ` sur ${metric.of}` : ''}`}
              onPress={metric.onPress}
              style={({ pressed }) => [styles.metric, pressed && styles.pressed]}
            >
              <View style={styles.metricLabel}>
                <Icon name={metric.icon} size={14} color={colors.accent} />
                <AppText variant="caption" numberOfLines={1} style={styles.soft}>
                  {metric.label}
                </AppText>
              </View>
              <AppText variant="heading" tabular numberOfLines={1} adjustsFontSizeToFit>
                {metric.value}
                {metric.of && (
                  <AppText variant="caption" tabular style={styles.soft}>
                    {` / ${metric.of}`}
                  </AppText>
                )}
              </AppText>
            </Pressable>
          </Fragment>
        ))}
      </View>
    </HeroSurface>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg + 2, padding: spacing.lg + 2 },
  text: { flex: 1, gap: 1 },
  steps: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 3 },
  soft: { color: '#BDB8D6' },
  metrics: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.07)' },
  metric: { flex: 1, minHeight: 64, justifyContent: 'center', gap: 2, paddingHorizontal: spacing.md },
  metricLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  divider: { width: 1, marginVertical: 14, backgroundColor: 'rgba(255, 255, 255, 0.08)' },
  pressed: { backgroundColor: 'rgba(255, 255, 255, 0.05)' },
});
