import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme';

import { AppText } from './AppText';
import { Fab } from './Fab';

interface TabScreenProps {
  title: string;
  subtitle?: string;
  /** Bouton affiché à droite du titre. */
  action?: ReactNode;
  /** Bouton flottant d'ajout. */
  fab?: { label: string; onPress: () => void };
  children: ReactNode;
}

/** Écran d'un onglet : titre, contenu défilant et bouton d'ajout. */
export function TabScreen({ title, subtitle, action, fab, children }: TabScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.lg },
          fab && styles.withFab,
        ]}>
        <View style={styles.header}>
          <View style={styles.flex}>
            <AppText variant="title" accessibilityRole="header">
              {title}
            </AppText>
            {subtitle && <AppText muted>{subtitle}</AppText>}
          </View>
          {action}
        </View>
        {children}
      </ScrollView>
      {fab && <Fab {...fab} />}
    </View>
  );
}

/** Écran ouvert par-dessus les onglets (le titre est dans la barre du haut). */
export function StackScreen({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}>
      {children}
    </ScrollView>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="heading" accessibilityRole="header" style={styles.flex}>
        {title}
      </AppText>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md, width: '100%', maxWidth: 640, alignSelf: 'center' },
  withFab: { paddingBottom: 96 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.xs },
  section: { flexDirection: 'row', alignItems: 'center', minHeight: 40, marginTop: spacing.sm },
});
