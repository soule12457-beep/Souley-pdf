import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, SectionList, StyleSheet, View } from 'react-native';

import { Loading } from '@/components/Loading';
import { Appear } from '@/components/Appear';
import { Button, IconButton } from '@/components/Button';
import { Card, placeOf } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { FAB_SPACE } from '@/components/Fab';
import { MonthGrid } from '@/components/MonthGrid';
import { SectionTitle, TabFrame } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { SwipePager } from '@/components/SwipePager';
import { DayTimeline } from '@/features/agenda/DayTimeline';
import { EventRow } from '@/features/agenda/EventRow';
import { listDayMarks, listEventsBetween, listEventsOfDay, type AgendaEvent } from '@/features/agenda/repository';
import { useEventMove } from '@/features/agenda/useEventMove';
import { WeekHeader, WeekStrip } from '@/features/agenda/WeekStrip';
import { WeekTimeline } from '@/features/agenda/WeekTimeline';
import { findConflicts } from '@/features/organize/engine';
import { AGENDA_VIEWS, getPreferences, savePreferences, type AgendaView } from '@/features/settings/preferences';
import { listTasksBetween, listTasksOfDay } from '@/features/tasks/repository';
import { TaskRow } from '@/features/tasks/TaskRow';
import { useMutation, useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { colors, spacing } from '@/theme';
import {
  addDays,
  addMonths,
  capitalize,
  formatDayLong,
  formatDayMedium,
  monthGrid,
  monthOf,
  startOfWeek,
  weekDays,
  type DayKey,
} from '@/utils/dates';

/** Période couverte par la vue Liste. */
const LIST_DAYS = 90;

export default function AgendaScreen() {
  const router = useRouter();
  const today = useToday();
  const mutate = useMutation();
  // La dernière vue utilisée est retrouvée à la réouverture de l'application.
  const saved = useQuery(getPreferences)?.agendaView;
  const [chosen, setChosen] = useState<AgendaView | null>(null);
  const view = chosen ?? saved;
  const [selected, setSelected] = useState<DayKey>(today);
  const [month, setMonth] = useState(monthOf(today));

  const select = (day: DayKey) => {
    setSelected(day);
    setMonth(monthOf(day));
  };
  const changeView = (next: AgendaView) => {
    setChosen(next);
    select(selected);
    void mutate((db) => savePreferences(db, { agendaView: next }));
  };
  /** Simple coup d'œil depuis la semaine : la vue préférée reste la semaine. */
  const openDay = (day: DayKey) => {
    setChosen('day');
    select(day);
  };
  if (!view) return <TabFrame title="Agenda">{null}</TabFrame>;
  const showToday = view !== 'list' && (selected !== today || month !== monthOf(today));

  return (
    <TabFrame
      title="Agenda"
      actions={
        <>
          {showToday && <Button variant="ghost" label="Aujourd'hui" onPress={() => select(today)} />}
          <IconButton icon="calendar-check" label="Organiser ma journée" onPress={() => router.push('/organize')} />
        </>
      }
      fab={{
        label: 'Ajouter un événement',
        onPress: () => router.push({ pathname: '/event-form', params: { day: view === 'list' ? today : selected } }),
      }}
    >
      <View style={styles.views}>
        <Segmented options={AGENDA_VIEWS} value={view} onChange={changeView} />
      </View>
      <Appear key={view} style={styles.flex}>
      {view === 'day' && <DayView selected={selected} today={today} onSelect={select} />}
      {view === 'week' && (
        <WeekView selected={selected} today={today} onSelect={select} onOpenDay={openDay} />
      )}
      {view === 'month' && (
        <MonthView selected={selected} today={today} month={month} onChangeMonth={setMonth} onSelect={select} />
      )}
      {view === 'list' && <UpcomingView today={today} />}
      </Appear>
    </TabFrame>
  );
}

interface DayViewProps {
  selected: DayKey;
  today: DayKey;
  onSelect: (day: DayKey) => void;
}

function useMarks(from: DayKey, to: DayKey) {
  const marks = useQuery(listDayMarks, from, to);
  return new Map(marks?.map((mark) => [mark.day, mark]));
}

function DayView({ selected, today, onSelect }: DayViewProps) {
  const monday = startOfWeek(selected);
  const marks = useMarks(monday, addDays(monday, 6));
  const events = useQuery(listEventsOfDay, selected);
  const tasks = useQuery(listTasksOfDay, selected);
  const { onMove, sheet } = useEventMove();
  return (
    <>
      <SwipePager onPrevious={() => onSelect(addDays(selected, -7))} onNext={() => onSelect(addDays(selected, 7))}>
        <WeekStrip selected={selected} today={today} marks={marks} onSelect={onSelect} />
      </SwipePager>
      {events && tasks && <DayTimeline day={selected} today={today} events={events} tasks={tasks} onMove={onMove} />}
      {sheet}
    </>
  );
}

function WeekView({ selected, today, onSelect, onOpenDay }: DayViewProps & { onOpenDay: (day: DayKey) => void }) {
  const days = weekDays(selected);
  const events = useQuery(listEventsBetween, days[0]!, days[6]!);
  const tasks = useQuery(listTasksBetween, days[0]!, days[6]!);
  const { onMove, sheet } = useEventMove();
  return (
    <>
      <WeekHeader selected={selected} onSelect={onSelect} />
      {events && tasks && (
        <SwipePager
          fill
          onPrevious={() => onSelect(addDays(selected, -7))}
          onNext={() => onSelect(addDays(selected, 7))}
        >
          <WeekTimeline days={days} today={today} events={events} tasks={tasks} onOpenDay={onOpenDay} onMove={onMove} />
        </SwipePager>
      )}
      {sheet}
    </>
  );
}

function MonthView({
  selected,
  today,
  month,
  onChangeMonth,
  onSelect,
}: DayViewProps & { month: string; onChangeMonth: (month: string) => void }) {
  const weeks = monthGrid(month);
  const marks = useMarks(weeks[0]![0]!, weeks.at(-1)![6]!);
  const events = useQuery(listEventsOfDay, selected);
  const tasks = useQuery(listTasksOfDay, selected);
  const count = (events?.length ?? 0) + (tasks?.length ?? 0);
  const inConflict = new Set(findConflicts(events ?? []).flat());
  return (
    <ScrollView contentContainerStyle={styles.list}>
      <Card style={styles.month}>
        <SwipePager
          onPrevious={() => onChangeMonth(addMonths(month, -1))}
          onNext={() => onChangeMonth(addMonths(month, 1))}
        >
          <MonthGrid
            month={month}
            today={today}
            selected={selected}
            marks={marks}
            onChangeMonth={onChangeMonth}
            onSelect={onSelect}
          />
        </SwipePager>
      </Card>
      <SectionTitle title={capitalize(formatDayLong(selected))} detail={count > 0 ? String(count) : undefined} />
      {events?.length === 0 && tasks?.length === 0 && <EmptyState icon="calendar" title="Rien de prévu ce jour-là" />}
      {events?.map((event, index) => (
        <EventRow key={event.id} event={event} conflict={inConflict.has(event)} place={placeOf(index, count)} />
      ))}
      {tasks?.map((task, index) => (
        <TaskRow
          key={task.id}
          task={task}
          today={today}
          showDay={false}
          timeColumn
          place={placeOf((events?.length ?? 0) + index, count)}
        />
      ))}
    </ScrollView>
  );
}

function UpcomingView({ today }: { today: DayKey }) {
  const events = useQuery(listEventsBetween, today, addDays(today, LIST_DAYS));
  if (!events) return <Loading />;
  const inConflict = new Set(findConflicts(events).flat());
  const sections: { day: DayKey; data: AgendaEvent[] }[] = [];
  for (const event of events) {
    const last = sections.at(-1);
    if (last?.day === event.day) last.data.push(event);
    else sections.push({ day: event.day, data: [event] });
  }
  return (
    <SectionList
      sections={sections}
      keyExtractor={(event) => `${event.id}-${event.day}`}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={styles.list}
      ListEmptyComponent={
        <EmptyState icon="calendar" title="Aucun événement à venir" message="Les trois prochains mois sont libres." />
      }
      renderSectionHeader={({ section }) => (
        <SectionTitle
          title={formatDayMedium(section.day, today)}
          color={section.day === today ? colors.accent : undefined}
        />
      )}
      renderItem={({ item, index, section }) => <EventRow event={item} conflict={inConflict.has(item)} place={placeOf(index, section.data.length)} />}
    />
  );
}

const styles = StyleSheet.create({
  views: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  flex: { flex: 1 },
  month: { marginTop: spacing.sm, padding: spacing.sm },
  list: { paddingBottom: FAB_SPACE },
});
