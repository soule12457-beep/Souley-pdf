import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { radius, spacing } from '@/theme';

import type { AgendaEvent } from './repository';

export function formatEventTime(event: AgendaEvent): string {
  if (!event.start_time) return 'Toute la journée';
  return event.end_time ? `${event.start_time} – ${event.end_time}` : event.start_time;
}

/** `dayLabel` précise le jour quand la ligne est affichée hors de l'agenda. */
export function EventRow({ event, dayLabel }: { event: AgendaEvent; dayLabel?: string }) {
  const router = useRouter();
  const details = [dayLabel, formatEventTime(event), event.location].filter(Boolean).join(' · ');
  return (
    <Card
      onPress={() => router.push({ pathname: '/event-form', params: { id: event.id } })}
      style={styles.card}>
      <View style={[styles.bar, { backgroundColor: event.color }]} />
      <View style={styles.content}>
        <AppText numberOfLines={2}>{event.title}</AppText>
        <AppText variant="caption" muted>
          {details}
        </AppText>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.md },
  bar: { width: 4, borderRadius: radius.full },
  content: { flex: 1, gap: 2 },
});
