import { useRouter } from 'expo-router';

import { EmptyState } from './EmptyState';
import { StackScreen } from './Screen';

/** Affiché quand l'élément demandé n'existe plus (par exemple depuis une ancienne notification). */
export function NotFound() {
  const router = useRouter();
  return (
    <StackScreen>
      <EmptyState
        icon="help-circle-outline"
        message="Cet élément n'existe plus."
        action={{ label: "Aller à l'accueil", onPress: () => router.navigate('/') }}
      />
    </StackScreen>
  );
}
