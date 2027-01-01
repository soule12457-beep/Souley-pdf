import { useRouter, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card, placeOf } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { Loading } from '@/components/Loading';
import { ProgressBar } from '@/components/Progress';
import { SectionTitle, StackScreen } from '@/components/Screen';
import { eventHref, formatEventTime } from '@/features/agenda/EventRow';
import { placeEnd, type Organization, type Suggestion, type SuggestionOf } from '@/features/organize/engine';
import { getOrganization } from '@/features/organize/repository';
import { SuggestionRow } from '@/features/organize/SuggestionRow';
import { useSuggestions } from '@/features/organize/useSuggestions';
import { getPreferences } from '@/features/settings/preferences';
import { useQuery } from '@/hooks/useData';
import { useMinute, useToday } from '@/hooks/useToday';
import { colors, gutter, spacing } from '@/theme';
import { capitalize, formatDayMedium, formatDuration } from '@/utils/dates';

const of = <K extends Suggestion['kind']>({ suggestions }: Organization, kind: K) =>
  suggestions.filter((item): item is SuggestionOf<K> => item.kind === kind);

const REASONS: Record<SuggestionOf<'move'>['reason'], string> = {
  late: 'En retard, et la journée est pleine',
  full: 'Ne tient plus dans la journée',
  overload: 'Pour alléger la journée',
  undated: 'Sans date pour l’instant',
};

/** Propositions d'organisation : conflits, planning du jour, reports et oublis. Chacune s'accepte ou se refuse. */
export default function OrganizeScreen() {
  const router = useRouter();
  const today = useToday();
  const minute = useMinute();
  const organization = useQuery(getOrganization, today, minute);
  const preferences = useQuery(getPreferences);
  const { busy, accept, acceptAll, decline } = useSuggestions();
  if (!organization || !preferences) return <StackScreen><Loading /></StackScreen>;

  const day = (value: string) => formatDayMedium(value, today);
  const openTask = (id: number): Href => ({ pathname: '/task-form', params: { id } });
  const conflicts = of(organization, 'conflict');
  const plan = [...of(organization, 'place')].sort((a, b) => (a.time < b.time ? -1 : 1));
  const moves = of(organization, 'move');
  const postponed = moves.filter((item) => item.reason !== 'undated');
  const forgotten = [...moves.filter((item) => item.reason === 'undated'), ...of(organization, 'remind')];
  const common = (suggestion: Suggestion, index: number, count: number) => ({
    disabled: busy,
    onAccept: () => void accept(suggestion),
    onDecline: () => void decline(suggestion),
    place: placeOf(index, count),
  });

  return (
    <StackScreen>
      <DayLoad {...organization} />
      {organization.suggestions.length === 0 && (
        <EmptyState
          icon="calendar-check"
          title="Tout est en ordre"
          message="Aucun conflit, aucun retard. Les propositions apparaîtront ici quand elles seront utiles."
        />
      )}

      {conflicts.length > 0 && (
        <>
          <SectionTitle title="En même temps" detail={String(conflicts.length)} color={colors.warning} />
          {conflicts.map((item, index) => (
            <SuggestionRow
              key={item.key}
              {...common(item, index, conflicts.length)}
              icon="triangle-alert"
              iconColor={colors.warning}
              title={`${item.event.title} et ${item.other.title}`}
              detail={`${capitalize(day(item.event.day))} · ${formatEventTime(item.event)} et ${formatEventTime(item.other)}\n${
                item.to ? `Déplacer « ${item.event.title} » à ${item.to.start_time} ?` : 'Pas d’autre place ce jour-là : touche pour modifier.'
              }`}
              acceptLabel="Déplacer"
              onOpen={() => router.push(eventHref(item.event))}
              onAccept={item.to ? () => void accept(item) : undefined}
            />
          ))}
        </>
      )}

      {plan.length > 0 && (
        <>
          <SectionTitle
            title="Ma journée"
            detail={String(plan.length)}
            action={
              plan.length > 1 && (
                <Button variant="ghost" label="Tout accepter" disabled={busy} onPress={() => void acceptAll(plan)} />
              )
            }
          />
          {plan.map((item, index) => {
            const end = placeEnd(item, preferences.taskMinutes);
            return (
              <SuggestionRow
                key={item.key}
                {...common(item, index, plan.length)}
                icon="clock"
                time={item.time}
                title={item.task.title}
                detail={[
                  end && `jusqu'à ${end}`,
                  item.late && 'en retard',
                  item.task.priority === 2 && 'priorité haute',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onOpen={() => router.push(openTask(item.task.id))}
              />
            );
          })}
        </>
      )}

      {postponed.length > 0 && (
        <>
          <SectionTitle
            title="À reporter"
            detail={String(postponed.length)}
            action={
              postponed.length > 1 && (
                <Button variant="ghost" label="Tout accepter" disabled={busy} onPress={() => void acceptAll(postponed)} />
              )
            }
          />
          {postponed.map((item, index) => (
            <SuggestionRow
              key={item.key}
              {...common(item, index, postponed.length)}
              icon="calendar-clock"
              title={item.task.title}
              detail={`${REASONS[item.reason]}${item.reason === 'overload' ? ` (${day(item.task.due_date!).toLowerCase()})` : ''}\nDéplacer : ${day(item.day).toLowerCase()} ?`}
              onOpen={() => router.push(openTask(item.task.id))}
            />
          ))}
        </>
      )}

      {forgotten.length > 0 && (
        <>
          <SectionTitle title="À ne pas oublier" detail={String(forgotten.length)} />
          {forgotten.map((item, index) => (
            <SuggestionRow
              key={item.key}
              {...common(item, index, forgotten.length)}
              icon={item.kind === 'remind' ? 'bell' : 'lightbulb'}
              title={item.task.title}
              detail={
                item.kind === 'remind'
                  ? `${capitalize(day(item.task.due_date!))} à ${item.task.due_time}, sans rappel\nEn ajouter un ?`
                  : `${REASONS[item.reason]}\nPrévoir : ${day(item.day).toLowerCase()} ?`
              }
              onOpen={() => router.push(openTask(item.task.id))}
            />
          ))}
        </>
      )}

      {organization.overloads.length > 0 && (
        <>
          <SectionTitle title="Journées chargées" />
          <Card style={styles.overloads}>
            {organization.overloads.map((item) => (
              <View key={item.day} style={styles.overload}>
                <AppText style={styles.flex}>{capitalize(day(item.day))}</AppText>
                <AppText variant="label" tabular style={{ color: colors.warning }}>
                  {formatDuration(item.minutes * 60)} prévues
                </AppText>
              </View>
            ))}
          </Card>
        </>
      )}
      <AppText variant="caption" style={styles.note}>
        Rien ne change sans ton accord. Ta journée va de {preferences.dayStart} à {preferences.dayEnd} ; une tâche sans
        durée compte {formatDuration(preferences.taskMinutes * 60)}. Modifiable dans les réglages.
      </AppText>
    </StackScreen>
  );
}

/** Temps demandé par les tâches sans heure, comparé au temps encore libre. */
function DayLoad({ freeMinutes, neededMinutes }: Organization) {
  const tooMuch = neededMinutes > freeMinutes;
  const ratio = neededMinutes === 0 ? 0 : freeMinutes === 0 ? 1 : neededMinutes / freeMinutes;
  const duration = (minutes: number) => formatDuration(minutes * 60);
  return (
    <Card style={styles.load}>
      <View style={styles.loadTitle}>
        <Icon name={tooMuch ? 'triangle-alert' : 'hourglass'} size={18} color={tooMuch ? colors.warning : colors.accent} />
        <AppText variant="heading" style={styles.flex}>
          {neededMinutes === 0 ? 'Rien à placer aujourd’hui'
          : tooMuch ? 'Journée trop chargée'
          : 'Tout tient dans la journée'}
        </AppText>
      </View>
      <ProgressBar progress={ratio} height={6} color={tooMuch ? colors.warning : colors.accent} />
      <AppText variant="label" muted tabular>
        {duration(neededMinutes)} de tâches sans heure · {duration(freeMinutes)} libres
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  load: { gap: spacing.md, marginTop: spacing.sm },
  loadTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  overloads: { paddingVertical: spacing.xs },
  overload: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  note: { paddingHorizontal: gutter, paddingTop: spacing.xl, color: colors.textFaint },
});
