import * as Notifications from 'expo-notifications';
import { DarkTheme, router, Stack, ThemeProvider, type ErrorBoundaryProps, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { migrate } from '@/database/migrations';
import { useFocusCompletion } from '@/features/focus/useFocusCompletion';
import { setupNotifications, syncReminders } from '@/services/notifications';
import { colors, spacing } from '@/theme';

void SplashScreen.preventAutoHideAsync();

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.background,
    text: colors.text,
    border: colors.border,
    primary: colors.accent,
  },
};

/** Ouvre l'écran concerné quand l'utilisateur touche une notification. */
function useNotificationNavigation() {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (response: Notifications.NotificationResponse) => {
      const url = response.notification.request.content.data?.url;
      if (typeof url !== 'string') return;
      router.push(url as Href);
      Notifications.clearLastNotificationResponse();
    };
    const last = Notifications.getLastNotificationResponse();
    if (last) open(last);
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, []);
}

function Navigator() {
  const db = useSQLiteContext();
  useNotificationNavigation();
  useFocusCompletion();

  useEffect(() => {
    void SplashScreen.hideAsync();
    setupNotifications()
      .then(() => syncReminders(db))
      .catch((error: unknown) => console.warn('Notifications indisponibles', error));
  }, [db]);

  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerStyle: { backgroundColor: colors.background },
        contentStyle: { backgroundColor: colors.background },
        animation: 'fade_from_bottom',
      }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Accueil' }} />
      <Stack.Screen name="task-form" options={{ title: 'Tâche' }} />
      <Stack.Screen name="event-form" options={{ title: 'Événement' }} />
      <Stack.Screen name="habit-form" options={{ title: 'Habitude' }} />
      <Stack.Screen name="project-form" options={{ title: 'Projet' }} />
      <Stack.Screen name="projects" options={{ title: 'Projets' }} />
      <Stack.Screen name="project/[id]" options={{ title: 'Projet' }} />
      <Stack.Screen name="stats" options={{ title: 'Statistiques' }} />
      <Stack.Screen name="settings" options={{ title: 'Réglages' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <SQLiteProvider databaseName="myday.db" onInit={migrate}>
        <Navigator />
      </SQLiteProvider>
    </ThemeProvider>
  );
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);
  return (
    <View style={styles.error}>
      <AppText variant="heading">Une erreur est survenue</AppText>
      <AppText muted style={styles.message}>
        Tes données sont conservées sur ce téléphone.
      </AppText>
      <AppText variant="caption" muted style={styles.message}>
        {error.message}
      </AppText>
      <Button label="Réessayer" onPress={retry} />
    </View>
  );
}

const styles = StyleSheet.create({
  error: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
    backgroundColor: colors.background,
  },
  message: { textAlign: 'center' },
});
