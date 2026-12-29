import { useRouter } from 'expo-router';
import { useState } from 'react';

import { ChipGroup } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { TabScreen } from '@/components/Screen';
import { listTasks, type TaskFilter } from '@/features/tasks/repository';
import { TaskRow } from '@/features/tasks/TaskRow';
import { useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';

const FILTERS: { value: TaskFilter; label: string; empty: string }[] = [
  { value: 'today', label: "Aujourd'hui", empty: "Aucune tâche à faire aujourd'hui." },
  { value: 'upcoming', label: 'À venir', empty: 'Aucune tâche prévue les prochains jours.' },
  { value: 'undated', label: 'Sans date', empty: 'Aucune tâche sans date.' },
  { value: 'done', label: 'Terminées', empty: 'Aucune tâche terminée pour le moment.' },
];

export default function TasksScreen() {
  const router = useRouter();
  const today = useToday();
  const [filter, setFilter] = useState<TaskFilter>('today');
  const tasks = useQuery(listTasks, filter, today);
  const addTask = () => router.push({ pathname: '/task-form', params: filter === 'undated' ? {} : { day: today } });

  return (
    <TabScreen title="Tâches" fab={{ label: 'Ajouter une tâche', onPress: addTask }}>
      <ChipGroup options={FILTERS} value={filter} onChange={setFilter} />
      {tasks?.length === 0 && (
        <EmptyState icon="checkbox-outline" message={FILTERS.find((item) => item.value === filter)!.empty} />
      )}
      {tasks?.map((task) => <TaskRow key={task.id} task={task} today={today} />)}
    </TabScreen>
  );
}
