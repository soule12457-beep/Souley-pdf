import { useState } from 'react';

import { BarChart } from '@/components/BarChart';
import { ChipGroup } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { StackScreen } from '@/components/Screen';
import { getStats, type DayStats } from '@/features/stats/repository';
import { useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { formatDuration } from '@/utils/dates';

const PERIODS = [
  { value: 7, label: '7 derniers jours' },
  { value: 30, label: '30 derniers jours' },
];

const countTasks = (value: number) => `${value} ${value > 1 ? 'tâches' : 'tâche'}`;
const habitRate = (day: DayStats) => (day.habitsPlanned === 0 ? 0 : (day.habitsDone / day.habitsPlanned) * 100);

export default function StatsScreen() {
  const today = useToday();
  const [period, setPeriod] = useState(7);
  const stats = useQuery(getStats, today, period);
  if (!stats) return null;

  const sum = (read: (day: DayStats) => number) => stats.reduce((total, day) => total + read(day), 0);
  const tasksDone = sum((day) => day.tasksDone);
  const focusSeconds = sum((day) => day.focusSeconds);
  const planned = sum((day) => day.habitsPlanned);
  const habitsDone = sum((day) => day.habitsDone);
  const isEmpty = tasksDone === 0 && focusSeconds === 0 && habitsDone === 0;

  return (
    <StackScreen>
      <ChipGroup options={PERIODS} value={period} onChange={setPeriod} />
      {isEmpty ? (
        <EmptyState
          icon="stats-chart-outline"
          message="Pas encore de données sur cette période. Termine une tâche, coche une habitude ou fais une session Focus."
        />
      ) : (
        <>
          <BarChart
            key={`tasks-${period}`}
            title="Tâches terminées"
            summary={countTasks(tasksDone)}
            data={stats.map((day) => ({ day: day.day, value: day.tasksDone }))}
            formatValue={countTasks}
            today={today}
          />
          <BarChart
            key={`focus-${period}`}
            title="Temps de Focus"
            summary={formatDuration(focusSeconds)}
            data={stats.map((day) => ({ day: day.day, value: day.focusSeconds }))}
            formatValue={formatDuration}
            today={today}
          />
          <BarChart
            key={`habits-${period}`}
            title="Habitudes réussies"
            summary={planned === 0 ? 'Aucune habitude prévue' : `${Math.round((habitsDone / planned) * 100)} % (${habitsDone} sur ${planned})`}
            data={stats.map((day) => ({ day: day.day, value: habitRate(day) }))}
            formatValue={(value) => `${Math.round(value)} %`}
            today={today}
          />
        </>
      )}
    </StackScreen>
  );
}
