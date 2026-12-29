import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconName } from '@/components/Button';
import { colors, spacing } from '@/theme';

const TABS = [
  { name: 'index', title: 'Accueil', icon: 'home' },
  { name: 'tasks', title: 'Tâches', icon: 'checkbox' },
  { name: 'agenda', title: 'Agenda', icon: 'calendar' },
  { name: 'habits', title: 'Habitudes', icon: 'repeat' },
  { name: 'focus', title: 'Focus', icon: 'timer' },
] as const;

const TAB_BAR_HEIGHT = 60;

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          height: TAB_BAR_HEIGHT + insets.bottom,
          paddingTop: spacing.xs,
          backgroundColor: colors.card,
          borderTopColor: colors.border,
        },
        tabBarLabelStyle: { fontSize: 11, lineHeight: 15 },
        tabBarAllowFontScaling: false,
      }}>
      {TABS.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarAccessibilityLabel: title,
            tabBarIcon: ({ focused }) => (
              <Ionicons name={(focused ? icon : `${icon}-outline`) as IconName} size={23} color={focused ? colors.accent : colors.textMuted} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
