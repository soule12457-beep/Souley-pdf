import { useRouter } from 'expo-router';

import { placeOf } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { SectionTitle } from '@/components/Screen';
import { useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';

import { ProjectCard } from './ProjectCard';
import { listProjects } from './repository';

/** Projets en cours puis terminés, à placer dans un écran défilant. */
export function ProjectList() {
  const router = useRouter();
  const today = useToday();
  const projects = useQuery(listProjects);
  if (!projects) return null;
  const active = projects.filter((project) => project.completed_at === null);
  const completed = projects.filter((project) => project.completed_at !== null);

  return (
    <>
      {active.length === 0 && (
        <EmptyState
          icon="folder"
          title="Aucun projet en cours"
          message="Un projet regroupe des tâches et montre leur avancement."
          action={{ label: 'Nouveau projet', onPress: () => router.push('/project-form') }}
        />
      )}
      {active.map((project, index) => (
        <ProjectCard key={project.id} project={project} today={today} place={placeOf(index, active.length)} />
      ))}
      {completed.length > 0 && <SectionTitle title="Terminés" detail={String(completed.length)} />}
      {completed.map((project, index) => (
        <ProjectCard key={project.id} project={project} today={today} place={placeOf(index, completed.length)} />
      ))}
    </>
  );
}
