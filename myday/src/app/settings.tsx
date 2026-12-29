import Constants from 'expo-constants';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, StyleSheet } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { StackScreen } from '@/components/Screen';
import {
  getNotificationStatus, requestNotificationPermission, type NotificationStatus,
} from '@/services/notifications';
import { spacing } from '@/theme';

const STATUS_TEXT: Record<NotificationStatus, string> = {
  granted: 'Les notifications sont autorisées.',
  denied: 'Les notifications sont bloquées. Autorise-les dans les réglages Android pour recevoir tes rappels.',
  undetermined: "Autorise les notifications pour recevoir tes rappels et la fin des sessions Focus.",
  unsupported: "Les notifications ne sont disponibles que dans l'application Android.",
};

export default function SettingsScreen() {
  const [status, setStatus] = useState<NotificationStatus | null>(null);
  const refresh = useCallback(() => {
    void getNotificationStatus().then(setStatus);
  }, []);

  useEffect(() => {
    refresh();
    // L'autorisation a pu changer dans les réglages Android.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  return (
    <StackScreen>
      <Card style={styles.card}>
        <AppText variant="heading">Notifications</AppText>
        {status && <AppText muted>{STATUS_TEXT[status]}</AppText>}
        {status === 'undetermined' && (
          <Button
            label="Autoriser les notifications"
            onPress={() => void requestNotificationPermission().then(setStatus)}
          />
        )}
        {(status === 'denied' || status === 'granted') && (
          <Button
            variant="secondary"
            label="Ouvrir les réglages Android"
            onPress={() => void Linking.openSettings()}
          />
        )}
      </Card>
      <Card style={styles.card}>
        <AppText variant="heading">Tes données</AppText>
        <AppText muted>
          {"Tout est enregistré uniquement sur ce téléphone : ni compte, ni envoi sur internet. Désinstaller l'application efface les données."}
        </AppText>
      </Card>
      <AppText variant="caption" muted style={styles.version}>
        MyDay {Constants.expoConfig?.version}
      </AppText>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  version: { textAlign: 'center' },
});
