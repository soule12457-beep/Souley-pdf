import Constants from 'expo-constants';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { SectionTitle, StackScreen } from '@/components/Screen';
import { BackupSettings } from '@/features/settings/BackupSettings';
import { NotificationSettings } from '@/features/settings/NotificationSettings';
import { PersonalSettings } from '@/features/settings/PersonalSettings';
import { getPreferences, savePreferences, type Preferences } from '@/features/settings/preferences';
import { useMutation, useQuery } from '@/hooks/useData';
import { colors, spacing } from '@/theme';

export default function SettingsScreen() {
  const mutate = useMutation();
  const preferences = useQuery(getPreferences);
  if (!preferences) return null;
  const change = (changes: Partial<Preferences>) => void mutate((db) => savePreferences(db, changes));
  return (
    <StackScreen>
      <Section title="Notifications">
        <NotificationSettings preferences={preferences} onChange={change} />
      </Section>
      <Section title="Personnalisation">
        <PersonalSettings preferences={preferences} onChange={change} />
      </Section>
      <Section title="Tes données">
        <BackupSettings />
      </Section>
      <AppText variant="caption" style={styles.version}>
        MyDay {Constants.expoConfig?.version}
      </AppText>
    </StackScreen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View>
      <SectionTitle title={title} />
      <View style={styles.section}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  version: { paddingTop: spacing.xxl, textAlign: 'center', color: colors.textFaint },
});
