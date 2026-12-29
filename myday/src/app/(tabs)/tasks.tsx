import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, SectionList, StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { FAB_SPACE } from '@/components/Fab';
import { SectionTitle, TabFrame } from '@/components/Screen';
import { FilterTabs, Segmented } from '@/components/Segmented';
import { ProjectList } from '@/features/projects/ProjectList';
import { countOpenTasks, listTasks, type Task, type TaskFilter } from '@/features/tasks/repository';
import { TaskRow } from '@/features/tasks/TaskRow';
import { useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { colors, spacing } from '@/theme';
import { capitalize, formatDayMedium, type DayKey } from '@/utils/dates';

const VIEWS = [
  { value: 'tasks', label: 'Tâches' },
  { value: 'projects', label: 'Projets' },
] as const;

const FILTERS = [
  { value: 'today', label: "Aujourd'hui" },
  { value: 'upcoming', label: 'À venir' },
  { value: 'undated', label: 'Sans date' },
  { value: 'done', label: 'Terminées' },
] as const;

const EMPTY: Record<TaskFilter, { title: string; message: string }> = {
  today: { title: 'Rien à faire aujourd’hui', message: 'Profites-en, ou prends de l’avance sur les prochains jours.' },
  upcoming: { title: 'Aucune tâche à venir', message: 'Les tâches prévues les prochains jours apparaîtront ici.' },
  undated: { title: 'Aucune tâche sans date', message: 'Note ici tes idées avant de leur donner un jour.' },
  done: { title: 'Aucune tâche terminée', message: 'Tes tâches cochées apparaîtront ici.' },
};

interface Section {
  key: string;
  title: string | null;
  late: boolean;
  data: Task[];
}

/** Range les tâches par jour ; les retards ont leur propre section. */
function toSections(tasks: Task[], filter: TaskFilter, today: DayKey): Section[] {
  if (filter === 'undated') return tasks.length > 0 ? [{ key: 'all', title: null, late: false, data: tasks }] : [];
  const sections: Section[] = [];
  for (const task of tasks) {
    const day = (filter === 'done' ? task.completed_day : task.due_date) ?? today;
    const late = filter === 'today' && day < today;
    const key = late ? 'late' : day;
    const last = sections.at(-1);
    if (last?.key === key) last.data.push(task);
    else sections.push({ key, title: late ? 'En retard' : capitalize(formatDayMedium(day, today)), late, data: [task] });
  }
  return sections;
}

export default function TasksScreen() {
  const router = useRouter();
  const today = useToday();
  const [view, setView] = useState<(typeof VIEWS)[number]['value']>('tasks');
  const [filter, setFilter] = useState<TaskFilter>('today');
  const tasks = useQuery(listTasks, filter, today);
  const counts = useQuery(countOpenTasks, today);
  const addTask = () =>
    router.push({ pathname: '/quick-add', params: filter === 'undated' ? {} : { day: today } });

  return (
    <TabFrame
      title={view === 'tasks' ? 'Tâches' : 'Projets'}
      actions={<IconButton icon="search" label="Rechercher" onPress={() => router.push('/search')} />}
      fab={
        view === 'tasks'
          ? { label: 'Ajouter une tâche', onPress: addTask }
          : { label: 'Nouveau projet', onPress: () => router.push('/project-form') }
      }>
      <View style={styles.views}>
        <Segmented options={VIEWS} value={view} onChange={setView} />
      </View>
      {view === 'projects' ? (
        <ScrollView contentContainerStyle={styles.list}>
          <ProjectList />
        </ScrollView>
      ) : (
        <>
          <FilterTabs
            options={FILTERS.map((item) => ({
              ...item,
              count: item.value === 'done' ? undefined : counts?.[item.value],
            }))}
            value={filter}
            onChange={setFilter}
          />
          {tasks && (
            <SectionList
              // Une clé par filtre remet la liste en haut quand on en change.
              key={filter}
              sections={toSections(tasks, filter, today)}
              keyExtractor={(task) => String(task.id)}
              stickySectionHeadersEnabled={false}
              contentContainerStyle={styles.list}
              ListEmptyComponent={<EmptyState icon={filter === 'done' ? 'check-check' : 'sun'} {...EMPTY[filter]} />}
              renderSectionHeader={({ section }) =>
                section.title ? (
                  <SectionTitle
                    title={section.title}
                    detail={String(section.data.length)}
                    color={section.late ? colors.danger : undefined}
                  />
                ) : null
              }
              renderItem={({ item, section }) => (
                <TaskRow task={item} today={today} showDay={section.late || filter === 'done'} />
              )}
            />
          )}
        </>
      )}
    </TabFrame>
  );
}

const styles = StyleSheet.create({
  views: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  list: { paddingTop: spacing.xs, paddingBottom: FAB_SPACE },
});
