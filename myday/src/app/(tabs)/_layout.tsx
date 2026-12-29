import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { colors, fonts, radius } from '@/theme';

const TABS = [
  { name: 'index', title: 'Accueil', icon: 'house' },
  { name: 'tasks', title: 'Tâches', icon: 'list-checks' },
  { name: 'agenda', title: 'Agenda', icon: 'calendar' },
  { name: 'habits', title: 'Habitudes', icon: 'repeat' },
  { name: 'focus', title: 'Focus', icon: 'timer' },
] as const;

const TAB_BAR_HEIGHT = 62;

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        // Les onglets cachés ne se redessinent pas : leurs données sont relues à leur retour.
        freezeOnBlur: true,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textFaint,
        tabBarStyle: {
          height: TAB_BAR_HEIGHT + insets.bottom,
          paddingTop: 7,
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          elevation: 0,
        },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 15, marginTop: 3 },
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
              <View style={[styles.icon, focused && styles.iconFocused]}>
                <Icon name={icon} size={20} color={focused ? colors.accent : colors.textFaint} />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  icon: { width: 52, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  iconFocused: { backgroundColor: colors.accentSoft },
});
