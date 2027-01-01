import { useRouter, useScrollToTop } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, SectionList, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { IconButton } from '@/components/Button';
import { placeOf } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { FAB_SPACE } from '@/components/Fab';
import { ProgressBar, toPercent } from '@/components/Progress';
import { SectionTitle, TabFrame } from '@/components/Screen';
import { FilterTabs, Segmented } from '@/components/Segmented';
import { ProjectList } from '@/features/projects/ProjectList';
import { listProjects } from '@/features/projects/repository';
import { getPreferences, savePreferences } from '@/features/settings/preferences';
import { applyCriteria, isFiltering, NO_CRITERIA, type TaskCriteria } from '@/features/tasks/filters';
import { FilterSheet } from '@/features/tasks/FilterSheet';
import {
  countTasks, DONE_LIMIT, getDayProgress, listTasks, type DayProgress, type Task, type TaskFilter,
} from '@/features/tasks/repository';
import { PRIORITY_OPTIONS } from '@/features/tasks/TaskFields';
import { TaskRow } from '@/features/tasks/TaskRow';
import { useMutation, useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import { colors, gutter, spacing } from '@/theme';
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

/** Range les tâches par jour, les retards à part, ou par priorité si l'utilisateur l'a choisi. */
function toSections(tasks: Task[], filter: TaskFilter, today: DayKey, byPriority: boolean): Section[] {
  if (byPriority) {
    return [...PRIORITY_OPTIONS].reverse().flatMap(({ value, label }) => {
      const data = tasks.filter((task) => task.priority === value);
      return data.length > 0 ? [{ key: `priority-${value}`, title: `Priorité ${label.toLowerCase()}`, late: false, data }] : [];
    });
  }
  if (filter === 'undated') return tasks.length > 0 ? [{ key: 'all', title: null, late: false, data: tasks }] : [];
  const sections: Section[] = [];
  for (const task of tasks) {
    const day = (filter === 'done' ? task.completed_day : task.due_date) ?? today;
    const late = filter === 'today' && day < today;
    const key = late ? 'late' : day;
    const last = sections.at(-1);
    if (last?.key === key) last.data.push(task);
    else
      sections.push({ key, title: late ? 'En retard' : capitalize(formatDayMedium(day, today)), late, data: [task] });
  }
  return sections;
}

export default function TasksScreen() {
  const router = useRouter();
  const today = useToday();
  const list = useRef<SectionList<Task, Section>>(null);
  // `scrollToLocation` échoue sur une liste vide : on passe par le défilement lui-même.
  useScrollToTop(useRef({ scrollToTop: () => list.current?.getScrollResponder()?.scrollTo({ y: 0 }) }));
  const [view, setView] = useState<(typeof VIEWS)[number]['value']>('tasks');
  const [filter, setFilter] = useState<TaskFilter>('today');
  const mutate = useMutation();
  const preferences = useQuery(getPreferences);
  const [chosen, setChosen] = useState<TaskCriteria | null>(null);
  const [filtering, setFiltering] = useState(false);
  const tasks = useQuery(listTasks, filter, today);
  const counts = useQuery(countTasks, today);
  const progress = useQuery(getDayProgress, today);
  const savedProjects = useQuery(listProjects);
  const projects = savedProjects ?? [];
  const wanted = chosen ?? preferences?.tasks ?? NO_CRITERIA;
  // Un projet supprimé ou terminé depuis ne doit pas laisser une liste vide sans explication.
  const projectGone =
    !!wanted.project && !projects.some((item) => item.id === wanted.project && item.completed_at === null);
  const criteria = projectGone ? { ...wanted, project: null } : wanted;
  const setCriteria = (next: TaskCriteria) => {
    setChosen(next);
    void mutate((db) => savePreferences(db, { tasks: next }));
  };
  const addTask = () =>
    router.push({
      pathname: '/quick-add',
      params: {
        ...(filter === 'undated' ? {} : { day: today }),
        ...(criteria.project ? { projectId: criteria.project } : {}),
      },
    });

  const showTasks = view === 'tasks';
  const active = isFiltering(criteria);
  const project = projects.find((item) => item.id === criteria.project);
  // Les tâches terminées restent dans l'ordre où elles l'ont été.
  const byPriority = criteria.sort === 'priority' && filter !== 'done';
  const visible =
    tasks && savedProjects && preferences && applyCriteria(tasks, byPriority ? criteria : { ...criteria, sort: 'date' });
  const showProgress = showTasks && progress !== undefined && progress.total > 0;

  return (
    <TabFrame
      title={showTasks ? 'Tâches' : 'Projets'}
      actions={
        <>
          {showTasks && (
            <IconButton
              icon="sliders-horizontal"
              label="Trier et filtrer"
              color={active || criteria.sort !== 'date' ? colors.accent : undefined}
              onPress={() => setFiltering(true)}
            />
          )}
          <IconButton icon="search" label="Rechercher" onPress={() => router.push('/search')} />
        </>
      }
      fab={
        showTasks
          ? { label: 'Ajouter une tâche', onPress: addTask }
          : { label: 'Nouveau projet', onPress: () => router.push('/project-form') }
      }
    >
      <View style={styles.views}>
        <Segmented options={VIEWS} value={view} onChange={setView} />
      </View>
      {!showTasks ? (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.projects}>
          <ProjectList />
        </ScrollView>
      ) : (
        <>
          <FilterTabs
            options={FILTERS.map((item) => ({ ...item, count: counts?.[item.value] }))}
            value={filter}
            onChange={setFilter}
          />
          {active && (
            <View style={styles.criteria}>
              {criteria.minPriority > 0 && (
                <Chip
                  icon="flag"
                  label={criteria.minPriority === 2 ? 'Priorité haute' : 'Moyenne et haute'}
                  selected
                  onPress={() => setFiltering(true)}
                  onClear={() => setCriteria({ ...criteria, minPriority: 0 })}
                />
              )}
              {criteria.project !== null && (
                <Chip
                  dotColor={project?.color}
                  label={project?.name ?? 'Sans projet'}
                  selected
                  onPress={() => setFiltering(true)}
                  onClear={() => setCriteria({ ...criteria, project: null })}
                />
              )}
            </View>
          )}
          {visible && (
            <SectionList
              ref={list}
              // Une clé par filtre remet la liste en haut quand on en change.
              key={filter}
              sections={toSections(visible, filter, today, byPriority)}
              keyExtractor={(task) => String(task.id)}
              stickySectionHeadersEnabled={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.list}
              ListHeaderComponent={
                showProgress && filter === 'today' ? (
                  <DayProgressLine {...progress} />
                ) : undefined
              }
              ListFooterComponent={
                filter === 'done' && tasks.length === DONE_LIMIT ? (
                  <AppText variant="caption" muted style={styles.footer}>
                    Les {DONE_LIMIT} dernières sont affichées. La recherche retrouve les plus anciennes.
                  </AppText>
                ) : undefined
              }
              ListEmptyComponent={
                active ? (
                  <EmptyState
                    icon="sliders-horizontal"
                    title="Aucune tâche avec ce filtre"
                    action={{ label: 'Effacer le filtre', icon: 'x', onPress: () => setCriteria({ ...NO_CRITERIA, sort: criteria.sort }) }}
                  />
                ) : filter === 'today' && showProgress ? (
                  <EmptyState
                    icon="check-check"
                    title="Tout est fait, bravo !"
                    message="Retrouve tes tâches dans Terminées."
                  />
                ) : (
                  <EmptyState icon={filter === 'done' ? 'check-check' : 'sun'} {...EMPTY[filter]} />
                )
              }
              renderSectionHeader={({ section }) =>
                section.title ? (
                  <SectionTitle
                    title={section.title}
                    detail={String(section.data.length)}
                    color={section.late ? colors.danger : undefined}
                  />
                ) : (
                  <View style={styles.untitled} />
                )
              }
              renderItem={({ item, index, section }) => (
                <TaskRow
                  task={item}
                  today={today}
                  showDay={section.late || filter === 'done' || byPriority}
                  place={placeOf(index, section.data.length)}
                />
              )}
            />
          )}
        </>
      )}
      <FilterSheet
        visible={filtering}
        onClose={() => setFiltering(false)}
        value={criteria}
        projects={projects.filter((item) => item.completed_at === null)}
        onChange={setCriteria}
      />
    </TabFrame>
  );
}

function DayProgressLine({ done, total, progress }: DayProgress) {
  const percent = toPercent(progress, total);
  return (
    <View style={styles.progress} accessible accessibilityLabel={`${done} sur ${total} terminées, ${percent} %`}>
      <View style={styles.progressText}>
        <AppText variant="label" muted>
          {done} sur {total} terminées
        </AppText>
        <AppText variant="label" tabular style={{ color: colors.accent }}>
          {percent} %
        </AppText>
      </View>
      <ProgressBar progress={progress / total} height={6} />
    </View>
  );
}

const styles = StyleSheet.create({
  views: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  criteria: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  projects: { paddingTop: spacing.md, paddingBottom: FAB_SPACE },
  list: { paddingBottom: FAB_SPACE },
  footer: { paddingHorizontal: gutter, paddingTop: spacing.lg, textAlign: 'center' },
  untitled: { height: spacing.lg },
  progress: { gap: spacing.sm, paddingHorizontal: gutter, paddingTop: spacing.lg },
  progressText: { flexDirection: 'row', justifyContent: 'space-between' },
});
