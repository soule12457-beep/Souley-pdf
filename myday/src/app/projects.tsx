import { Stack, useRouter } from 'expo-router';

import { IconButton } from '@/components/Button';
import { StackScreen } from '@/components/Screen';
import { ProjectList } from '@/features/projects/ProjectList';
import { colors } from '@/theme';

export default function ProjectsScreen() {
  const router = useRouter();
  return (
    <StackScreen>
      <Stack.Screen
        options={{
          headerRight: () => (
            <IconButton icon="plus" color={colors.accent} label="Nouveau projet" onPress={() => router.push('/project-form')} />
          ),
        }}
      />
      <ProjectList />
    </StackScreen>
  );
}
