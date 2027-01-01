import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { CardRow, SINGLE_ROW, type RowPlace } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { useToday } from '@/hooks/useToday';
import { hapticTick } from '@/services/haptics';
import { colors, eventTone, radius, spacing } from '@/theme';

import { EventMenu } from './EventMenu';
import type { AgendaEvent } from './repository';

export function formatEventTime(event: AgendaEvent): string {
  if (!event.start_time) return 'Toute la journée';
  return event.end_time ? `${event.start_time} – ${event.end_time}` : event.start_time;
}

/** Adresse du formulaire ; le jour distingue les occurrences d'une même série. */
export const eventHref = (event: AgendaEvent) =>
  ({ pathname: '/event-form', params: { id: event.id, day: event.day } }) as const;

interface EventRowProps {
  event: AgendaEvent;
  past?: boolean;
  /** Un autre événement a lieu en même temps. */
  conflict?: boolean;
  place?: RowPlace;
}

/** Un événement : heure à gauche, puis titre et lieu. `past` atténue ce qui est déjà passé. */
export function EventRow({ event, past = false, conflict = false, place = SINGLE_ROW }: EventRowProps) {
  const router = useRouter();
  const today = useToday();
  // Créé au premier appui long, comme pour les tâches.
  const [menu, setMenu] = useState<'none' | 'open' | 'closed'>('none');
  const time = event.end_time ? `jusqu'à ${event.end_time}` : event.start_time ? null : 'Toute la journée';
  const details = [time, event.location].filter(Boolean).join(' · ');
  return (
    <CardRow place={place}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[event.title, formatEventTime(event), event.location, conflict && 'en même temps qu’un autre'].filter(Boolean).join(', ')}
        accessibilityHint="Ouvre l'événement. Maintiens pour plus d'actions."
        onPress={() => router.push(eventHref(event))}
        onLongPress={() => {
          hapticTick();
          setMenu('open');
        }}
        style={({ pressed }) => [styles.row, past && styles.past, pressed && styles.pressed]}
      >
        <AppText variant="caption" muted tabular style={styles.time}>
          {event.start_time ?? ''}
        </AppText>
        <View style={styles.barColumn}>
          <View style={[styles.bar, { backgroundColor: eventTone(event.tone).main }]} />
        </View>
        <View style={styles.content}>
          <AppText numberOfLines={2}>{event.title}</AppText>
          {(details !== '' || event.repeat || conflict) && (
            <View style={styles.meta}>
              {conflict && <Icon name="triangle-alert" size={13} color={colors.warning} />}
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
      {menu !== 'none' && (
        <EventMenu event={event} today={today} visible={menu === 'open'} onClose={() => setMenu('closed')} />
      )}
    </CardRow>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 52, flexDirection: 'row', paddingHorizontal: spacing.lg },
  pressed: { backgroundColor: colors.cardRaised },
  past: { opacity: 0.45 },
  time: { width: 38, lineHeight: 46 },
  barColumn: { width: 48, alignItems: 'center', paddingVertical: 10 },
  bar: { flex: 1, width: 4, borderRadius: radius.full },
  content: { flex: 1, justifyContent: 'center', gap: 2, paddingVertical: 11, marginLeft: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shrink: { flexShrink: 1 },
});
