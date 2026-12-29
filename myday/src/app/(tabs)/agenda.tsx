import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { SectionTitle, TabScreen } from '@/components/Screen';
import { EventRow } from '@/features/agenda/EventRow';
import { MonthCalendar } from '@/features/agenda/MonthCalendar';
import { listEventsOfDay } from '@/features/agenda/repository';
import { listTasksOfDay } from '@/features/tasks/repository';
import { TaskRow } from '@/features/tasks/TaskRow';
import { useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { capitalize, formatDayLong, monthOf, type DayKey } from '@/utils/dates';

export default function AgendaScreen() {
  const router = useRouter();
  const today = useToday();
  const [selected, setSelected] = useState<DayKey>(today);
  const [month, setMonth] = useState(monthOf(today));
  const events = useQuery(listEventsOfDay, selected);
  const tasks = useQuery(listTasksOfDay, selected);

  const select = (day: DayKey) => {
    setSelected(day);
    setMonth(monthOf(day));
  };
  const addEvent = () => router.push({ pathname: '/event-form', params: { day: selected } });
  const showToday = selected !== today || month !== monthOf(today);

  return (
    <TabScreen
      title="Agenda"
      action={showToday && <Button variant="secondary" label="Aujourd'hui" onPress={() => select(today)} />}
      fab={{ label: 'Ajouter un événement', onPress: addEvent }}>
      <MonthCalendar month={month} selected={selected} today={today} onChangeMonth={setMonth} onSelect={select} />
      <SectionTitle title={capitalize(formatDayLong(selected))} />
      {events?.length === 0 && tasks?.length === 0 && (
        <EmptyState icon="calendar-outline" message="Rien de prévu ce jour-là." />
      )}
      {events?.map((event) => <EventRow key={event.id} event={event} />)}
      {tasks?.map((task) => <TaskRow key={task.id} task={task} today={today} />)}
    </TabScreen>
  );
}
