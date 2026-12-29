import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { colors, gutter, radius } from '@/theme';

import type { AgendaEvent } from './repository';

export function formatEventTime(event: AgendaEvent): string {
  if (!event.start_time) return 'Toute la journée';
  return event.end_time ? `${event.start_time} – ${event.end_time}` : event.start_time;
}

/** Adresse du formulaire ; le jour distingue les occurrences d'une même série. */
export const eventHref = (event: AgendaEvent) =>
  ({ pathname: '/event-form', params: { id: event.id, day: event.day } }) as const;

/** Un événement : heure à gauche, puis titre et lieu. `past` atténue ce qui est déjà passé. */
export function EventRow({ event, past = false }: { event: AgendaEvent; past?: boolean }) {
  const router = useRouter();
  const time = event.end_time ? `jusqu'à ${event.end_time}` : event.start_time ? null : 'Toute la journée';
  const details = [time, event.location].filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[event.title, formatEventTime(event), event.location].filter(Boolean).join(', ')}
      onPress={() => router.push(eventHref(event))}
      style={({ pressed }) => [styles.row, past && styles.past, pressed && styles.pressed]}>
      <AppText variant="caption" muted tabular style={styles.time}>
        {event.start_time ?? ''}
      </AppText>
      <View style={styles.barColumn}>
        <View style={[styles.bar, { backgroundColor: event.color }]} />
      </View>
      <View style={styles.content}>
        <AppText numberOfLines={2}>{event.title}</AppText>
        {(details !== '' || event.repeat) && (
          <View style={styles.meta}>
            {details !== '' && (
              <AppText variant="caption" muted tabular numberOfLines={1} style={styles.shrink}>
                {details}
              </AppText>
            )}
            {event.repeat && <Icon name="repeat" size={13} color={colors.textFaint} />}
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 52, flexDirection: 'row', paddingLeft: gutter, paddingRight: gutter },
  pressed: { backgroundColor: colors.card },
  past: { opacity: 0.45 },
  time: { width: 38, lineHeight: 46 },
  barColumn: { width: 48, alignItems: 'center', paddingVertical: 10 },
  bar: { flex: 1, width: 4, borderRadius: radius.full },
  content: { flex: 1, justifyContent: 'center', gap: 2, paddingVertical: 11, marginLeft: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shrink: { flexShrink: 1 },
});
