import { useRouter } from 'expo-router';

import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { StackScreen } from './Screen';

/** Affiché quand l'élément demandé n'existe plus (par exemple depuis une ancienne notification). */
export function NotFound() {
  const router = useRouter();
  return (
    <StackScreen>
      <EmptyState icon="circle-help" title="Cet élément n'existe plus." message="Il a sans doute été supprimé." />
      <Button variant="ghost" label="Aller à l'accueil" onPress={() => router.navigate('/')} />
    </StackScreen>
  );
}
