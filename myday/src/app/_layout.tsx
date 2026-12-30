import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { DarkTheme, router, Stack, ThemeProvider, type ErrorBoundaryProps, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { iconFont } from '@/components/Icon';
import { Overlays } from '@/components/Overlays';
import { migrate } from '@/database/migrations';
import { useFocusEngine } from '@/features/focus/useFocusEngine';
import { applyLiveChange } from '@/services/liveTimer';
import { setupNotifications, syncReminders } from '@/services/notifications';
import { colors, fonts, spacing } from '@/theme';

/** Une pause faite depuis la notification, application fermée, est enregistrée avant toute lecture du minuteur. */
async function openDatabase(db: SQLiteDatabase) {
  await migrate(db);
  await applyLiveChange(db);
}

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
  useFocusEngine();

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
        headerTitleStyle: { fontFamily: fonts.titleMedium, fontSize: 17 },
        headerStyle: { backgroundColor: colors.background },
        contentStyle: { backgroundColor: colors.background },
        animation: 'fade_from_bottom',
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Accueil' }} />
      <Stack.Screen
        name="quick-add"
        options={{
          headerShown: false,
          title: 'Nouvelle tâche',
          presentation: 'transparentModal',
          animation: 'fade',
          contentStyle: { backgroundColor: 'transparent' },
        }}
      />
      <Stack.Screen name="search" options={{ title: 'Rechercher', animation: 'fade' }} />
      <Stack.Screen name="task-form" options={{ title: 'Tâche' }} />
      <Stack.Screen name="event-form" options={{ title: 'Événement' }} />
      <Stack.Screen name="habit-form" options={{ title: 'Habitude' }} />
      <Stack.Screen name="habit/[id]" options={{ title: '' }} />
      <Stack.Screen name="project-form" options={{ title: 'Projet' }} />
      <Stack.Screen name="projects" options={{ title: 'Projets' }} />
      <Stack.Screen name="project/[id]" options={{ title: '' }} />
      <Stack.Screen name="focus-history" options={{ title: 'Sessions Focus' }} />
      <Stack.Screen name="stats" options={{ title: 'Statistiques' }} />
      <Stack.Screen name="settings" options={{ title: 'Réglages' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    ...iconFont,
  });
  // Si une police manque, l'application s'ouvre quand même avec celle du téléphone.
  if (!fontsLoaded && !fontError) return null;
  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={theme}>
        <StatusBar style="light" />
        <SQLiteProvider databaseName="myday.db" onInit={openDatabase}>
          <Navigator />
        </SQLiteProvider>
        <Overlays />
      </ThemeProvider>
    </GestureHandlerRootView>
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
  root: { flex: 1, backgroundColor: colors.background },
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
