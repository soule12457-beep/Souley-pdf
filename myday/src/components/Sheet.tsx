import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, gutter, radius, spacing, touchTarget } from '@/theme';

import { Appear } from './Appear';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

/** Panneau qui monte du bas de l'écran. Se ferme avec Retour ou en touchant à côté. */
export function Sheet({ visible, onClose, title, children }: SheetProps) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onClose}>
      {/* Une fenêtre Android à part : les gestes (curseurs) y ont besoin de leur propre racine. */}
      <GestureHandlerRootView style={styles.root}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={onClose} style={styles.backdrop} />
        <Appear
          slide={360}
          accessibilityViewIsModal
          style={[styles.sheet, { maxHeight: height * 0.88, paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          {title && (
            <AppText variant="heading" accessibilityRole="header" style={styles.title}>
              {title}
            </AppText>
          )}
          {children}
        </Appear>
      </GestureHandlerRootView>
    </Modal>
  );
}

export interface Option<T> {
  value: T;
  label: string;
  detail?: string;
  icon?: IconName;
  color?: string;
  danger?: boolean;
}

interface OptionSheetProps<T> {
  visible: boolean;
  onClose: () => void;
  title?: string;
  options: readonly Option<T>[];
  /** Valeur cochée ; absent pour une liste d'actions. */
  value?: T;
  onSelect: (value: T) => void;
}

export function OptionSheet<T extends string | number | null>({
  visible, onClose, title, options, value, onSelect,
}: OptionSheetProps<T>) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <ScrollView bounces={false}>
        {options.map((option) => {
          const selected = value !== undefined && option.value === value;
          const color = option.danger ? colors.danger : selected ? colors.accent : colors.text;
          return (
            <Pressable
              key={String(option.value)}
              accessibilityRole="button"
              accessibilityLabel={option.label}
              accessibilityState={{ selected }}
              onPress={() => {
                onClose();
                onSelect(option.value);
              }}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
              {option.icon && (
                <Icon name={option.icon} color={option.color ?? (option.danger ? colors.danger : colors.textMuted)} />
              )}
              {!option.icon && option.color && <View style={[styles.dot, { backgroundColor: option.color }]} />}
              <AppText numberOfLines={2} style={[styles.optionLabel, { color }]}>
                {option.label}
              </AppText>
              {option.detail && (
                <AppText variant="caption" muted>
                  {option.detail}
                </AppText>
              )}
              {selected && <Icon name="check" color={colors.accent} />}
            </Pressable>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.backdrop },
  sheet: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingTop: spacing.sm,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.card,
  },
  handle: {
    width: 36,
    height: 4,
    alignSelf: 'center',
    marginBottom: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.borderStrong,
  },
  title: { paddingHorizontal: gutter, paddingVertical: spacing.sm },
  option: {
    minHeight: touchTarget + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: gutter,
    paddingVertical: spacing.sm,
  },
  optionLabel: { flex: 1 },
  pressed: { backgroundColor: colors.cardRaised },
  dot: { width: 10, height: 10, borderRadius: radius.full },
});
