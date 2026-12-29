import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { IconButton } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { confirmDelete } from '@/components/Overlays';
import { deleteSession, listRecentSessions } from '@/features/focus/repository';
import { useMutation, useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { gutter, spacing } from '@/theme';
import { formatDayMedium, formatDuration, toTimeKey } from '@/utils/dates';

const MAX_SESSIONS = 200;

export default function FocusHistoryScreen() {
  const insets = useSafeAreaInsets();
  const today = useToday();
  const mutate = useMutation();
  const sessions = useQuery(listRecentSessions, MAX_SESSIONS);
  if (!sessions) return null;
  return (
    <FlatList
      data={sessions}
      keyExtractor={(session) => String(session.id)}
      contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}
      ListEmptyComponent={
        <EmptyState icon="timer" title="Aucune session" message="Tes sessions terminées apparaîtront ici." />
      }
      renderItem={({ item }) => (
        <View style={styles.row}>
          <View style={styles.text}>
            <AppText numberOfLines={2}>{item.task_title ?? 'Session libre'}</AppText>
            <AppText variant="caption" muted tabular>
              {formatDayMedium(item.day, today)} à {toTimeKey(new Date(item.started_at))}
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
      )}
    />
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 10, paddingLeft: gutter, paddingRight: spacing.sm },
  text: { flex: 1, gap: 2 },
});
