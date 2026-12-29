import { useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { SectionTitle, StackScreen } from '@/components/Screen';
import { ProjectCard } from '@/features/projects/ProjectCard';
import { listProjects } from '@/features/projects/repository';
import { useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';

export default function ProjectsScreen() {
  const router = useRouter();
  const today = useToday();
  const projects = useQuery(listProjects);
  const active = projects?.filter((project) => project.completed_at === null) ?? [];
  const completed = projects?.filter((project) => project.completed_at !== null) ?? [];

  return (
    <StackScreen>
      <Button icon="add" label="Nouveau projet" onPress={() => router.push('/project-form')} />
      {projects && active.length === 0 && (
        <EmptyState icon="folder-open-outline" message="Aucun projet en cours. Un projet regroupe des tâches et montre leur avancement." />
      )}
      {active.map((project) => (
        <ProjectCard key={project.id} project={project} today={today} />
      ))}
      {completed.length > 0 && <SectionTitle title="Terminés" />}
      {completed.map((project) => (
        <ProjectCard key={project.id} project={project} today={today} />
      ))}
    </StackScreen>
  );
}
