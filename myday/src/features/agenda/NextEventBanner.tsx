import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { colors, eventTone, radius, spacing } from '@/theme';
import { formatDuration, toMinutes } from '@/utils/dates';

import { eventHref, formatEventTime } from './EventRow';
import type { AgendaEvent } from './repository';

/** Événement en cours ou prochain événement de la journée, avec le temps restant. */
export function NextEventBanner({ event, minute }: { event: AgendaEvent; minute: string }) {
  const router = useRouter();
  const tone = eventTone(event.tone);
  const now = toMinutes(minute);
  const start = toMinutes(event.start_time ?? minute);
  const when =
    start > now ? `Dans ${formatDuration((start - now) * 60)}`
    : event.end_time ? `En cours, encore ${formatDuration((toMinutes(event.end_time) - now) * 60)}`
    : 'Maintenant';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${when} : ${event.title}`}
      onPress={() => router.push(eventHref(event))}
      style={({ pressed }) => [styles.root, { backgroundColor: tone.soft }, pressed && styles.pressed]}>
      <View style={[styles.bar, { backgroundColor: tone.main }]} />
      <View style={styles.text}>
        <AppText variant="caption" tabular style={{ color: colors.textMuted }}>
          {when}
        </AppText>
        <AppText variant="heading" numberOfLines={2}>
          {event.title}
        </AppText>
        <AppText variant="caption" muted tabular numberOfLines={1}>
          {[formatEventTime(event), event.location].filter(Boolean).join(' · ')}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    gap: 14,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    padding: 14,
    borderRadius: radius.lg,
  },
  pressed: { opacity: 0.75 },
  bar: { width: 4, borderRadius: radius.full },
  text: { flex: 1, gap: 2 },
});
