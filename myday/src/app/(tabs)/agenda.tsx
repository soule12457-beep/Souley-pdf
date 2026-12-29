import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, SectionList, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { FAB_SPACE } from '@/components/Fab';
import { MonthGrid } from '@/components/MonthGrid';
import { SectionTitle, TabFrame } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { DayTimeline } from '@/features/agenda/DayTimeline';
import { EventRow } from '@/features/agenda/EventRow';
import { listDayMarks, listEventsBetween, listEventsOfDay, type AgendaEvent } from '@/features/agenda/repository';
import { WeekStrip } from '@/features/agenda/WeekStrip';
import { listTasksOfDay } from '@/features/tasks/repository';
import { TaskRow } from '@/features/tasks/TaskRow';
import { useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { colors, spacing } from '@/theme';
import { addDays, capitalize, formatDayLong, formatDayMedium, monthGrid, monthOf, startOfWeek, type DayKey } from '@/utils/dates';

const VIEWS = [
  { value: 'day', label: 'Jour' },
  { value: 'month', label: 'Mois' },
  { value: 'list', label: 'Liste' },
] as const;

/** Période couverte par la vue Liste. */
const LIST_DAYS = 90;

export default function AgendaScreen() {
  const router = useRouter();
  const today = useToday();
  const [view, setView] = useState<(typeof VIEWS)[number]['value']>('day');
  const [selected, setSelected] = useState<DayKey>(today);
  const [month, setMonth] = useState(monthOf(today));

  const select = (day: DayKey) => {
    setSelected(day);
    setMonth(monthOf(day));
  };
  const changeView = (next: typeof view) => {
    setView(next);
    setMonth(monthOf(selected));
  };
  const showToday = view !== 'list' && (selected !== today || month !== monthOf(today));

  return (
    <TabFrame
      title="Agenda"
      actions={showToday && <Button variant="ghost" label="Aujourd'hui" onPress={() => select(today)} />}
      fab={{
        label: 'Ajouter un événement',
        onPress: () => router.push({ pathname: '/event-form', params: { day: view === 'list' ? today : selected } }),
      }}>
      <View style={styles.views}>
        <Segmented options={VIEWS} value={view} onChange={changeView} />
      </View>
      {view === 'day' && <DayView selected={selected} today={today} onSelect={select} />}
      {view === 'month' && (
        <MonthView selected={selected} today={today} month={month} onChangeMonth={setMonth} onSelect={select} />
      )}
      {view === 'list' && <UpcomingView today={today} />}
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
  return (
    <>
      <WeekStrip selected={selected} today={today} marks={marks} onSelect={onSelect} />
      {events && tasks && <DayTimeline day={selected} today={today} events={events} tasks={tasks} />}
    </>
  );
}

function MonthView({
  selected, today, month, onChangeMonth, onSelect,
}: DayViewProps & { month: string; onChangeMonth: (month: string) => void }) {
  const weeks = monthGrid(month);
  const marks = useMarks(weeks[0]![0]!, weeks.at(-1)![6]!);
  const events = useQuery(listEventsOfDay, selected);
  const tasks = useQuery(listTasksOfDay, selected);
  return (
    <ScrollView contentContainerStyle={styles.list}>
      <View style={styles.month}>
        <MonthGrid
          month={month}
          today={today}
          selected={selected}
          marks={marks}
          onChangeMonth={onChangeMonth}
          onSelect={onSelect}
        />
      </View>
      <SectionTitle title={capitalize(formatDayLong(selected))} />
      {events?.length === 0 && tasks?.length === 0 && (
        <EmptyState icon="calendar" title="Rien de prévu ce jour-là" />
      )}
      {events?.map((event) => <EventRow key={event.id} event={event} />)}
      {tasks?.map((task) => <TaskRow key={task.id} task={task} today={today} showDay={false} timeColumn />)}
    </ScrollView>
  );
}

function UpcomingView({ today }: { today: DayKey }) {
  const events = useQuery(listEventsBetween, today, addDays(today, LIST_DAYS));
  if (!events) return null;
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
      renderItem={({ item }) => <EventRow event={item} />}
    />
  );
}

const styles = StyleSheet.create({
  views: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  month: { paddingHorizontal: spacing.md },
  list: { paddingBottom: FAB_SPACE },
});
