import { SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { IconButton } from '@/components/Button';
import { CardRow, placeOf } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { confirmDelete } from '@/components/Overlays';
import { SectionTitle } from '@/components/Screen';
import { FocusStats } from '@/features/focus/FocusStats';
import { deleteSession, listRecentSessions, type FocusSession } from '@/features/focus/repository';
import { useMutation, useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { colors, radius, spacing } from '@/theme';
import { formatDayMedium, formatDuration, toTimeKey, type DayKey } from '@/utils/dates';

const MAX_SESSIONS = 200;

interface Section {
  day: DayKey;
  data: FocusSession[];
}

function byDay(sessions: FocusSession[]): Section[] {
  const sections: Section[] = [];
  for (const session of sessions) {
    const last = sections.at(-1);
    if (last?.day === session.day) last.data.push(session);
    else sections.push({ day: session.day, data: [session] });
  }
  return sections;
}

export default function FocusHistoryScreen() {
  const insets = useSafeAreaInsets();
  const today = useToday();
  const mutate = useMutation();
  const sessions = useQuery(listRecentSessions, MAX_SESSIONS);
  if (!sessions) return null;
  return (
    <SectionList
      sections={byDay(sessions)}
      keyExtractor={(session) => String(session.id)}
      stickySectionHeadersEnabled={false}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}
      ListHeaderComponent={sessions.length > 0 ? <FocusStats /> : undefined}
      ListEmptyComponent={
        <EmptyState icon="timer" title="Aucune session" message="Tes sessions terminées apparaîtront ici." />
      }
      renderSectionHeader={({ section }) => (
        <SectionTitle
          title={formatDayMedium(section.day, today)}
          detail={formatDuration(section.data.reduce((total, session) => total + session.duration_seconds, 0))}
        />
      )}
      renderItem={({ item, index, section }) => (
        <CardRow place={placeOf(index, section.data.length)}>
          <View style={styles.row}>
            <View style={styles.badge}>
              <Icon name="timer" size={17} color={colors.accent} />
            </View>
            <View style={styles.text}>
              <AppText numberOfLines={2}>{item.task_title ?? 'Session libre'}</AppText>
              <AppText variant="caption" muted tabular>
                {toTimeKey(new Date(item.started_at))}
              </AppText>
            </View>
            <AppText variant="label" tabular>
              {formatDuration(item.duration_seconds)}
            </AppText>
            <IconButton
              icon="trash-2"
              size={18}
              label="Supprimer cette session"
              onPress={() =>
                confirmDelete('Supprimer cette session ?', 'Elle ne comptera plus dans tes statistiques.', () => {
                  void mutate((db) => deleteSession(db, item.id));
                })
              }
            />
          </View>
        </CardRow>
      )}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
  },
  badge: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
  },
  text: { flex: 1, gap: 1 },
});
