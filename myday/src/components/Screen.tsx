import { useScrollToTop } from 'expo-router';
import { useRef, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, gutter, radius, spacing } from '@/theme';

import { AppText } from './AppText';
import { Fab, FAB_SPACE } from './Fab';

interface TabFrameProps {
  title: string;
  subtitle?: string;
  /** Boutons à droite du titre. */
  actions?: ReactNode;
  /** Bouton flottant d'ajout. */
  fab?: { label: string; onPress: () => void };
  children: ReactNode;
}

/** Cadre commun des onglets : titre fixe, contenu libre et bouton d'ajout. */
export function TabFrame({ title, subtitle, actions, fab, children }: TabFrameProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <AppText variant="title" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
            {title}
          </AppText>
          {subtitle && (
            <AppText variant="label" muted numberOfLines={2}>
              {subtitle}
            </AppText>
          )}
        </View>
        {actions}
      </View>
      {children}
      {fab && <Fab {...fab} />}
    </View>
  );
}

/** Onglet dont le contenu tient dans un simple défilement. Toucher l'onglet actif ramène en haut. */
export function TabScreen({ children, ...frame }: TabFrameProps) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(scroll);
  return (
    <TabFrame {...frame}>
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: frame.fab ? FAB_SPACE : spacing.xl }}
      >
        {children}
      </ScrollView>
    </TabFrame>
  );
}

/** Écran ouvert par-dessus les onglets (le titre est dans la barre du haut). */
export function StackScreen({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.root}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}
    >
      {children}
    </ScrollView>
  );
}

interface SectionTitleProps {
  title: string;
  /** Petit complément, par exemple le nombre d'éléments. */
  detail?: string;
  color?: string;
  action?: ReactNode;
}

export function SectionTitle({ title, detail, color, action }: SectionTitleProps) {
  return (
    <View style={styles.section}>
      <AppText variant="section" accessibilityRole="header" style={color ? { color } : undefined}>
        {title}
      </AppText>
      {detail && (
        <View style={styles.badge}>
          <AppText variant="caption" tabular style={{ color: color ?? colors.textMuted }}>
            {detail}
          </AppText>
        </View>
      )}
      <View style={styles.flex} />
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    minHeight: 76,
    paddingLeft: gutter,
    paddingRight: spacing.sm,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    marginTop: spacing.lg,
    paddingLeft: gutter,
    paddingRight: spacing.md,
    backgroundColor: colors.background,
  },
  badge: {
    minWidth: 24,
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: radius.full,
    backgroundColor: colors.cardRaised,
  },
});
