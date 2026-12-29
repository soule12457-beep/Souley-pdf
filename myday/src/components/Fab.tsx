import { Pressable, StyleSheet } from 'react-native';

import { colors, spacing } from '@/theme';

import { Icon } from './Icon';

/** Place à laisser sous une liste pour que le bouton ne cache jamais le dernier élément. */
export const FAB_SPACE = 92;

export function Fab({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.fab, pressed && styles.pressed]}>
      <Icon name="plus" size={26} color={colors.onAccent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: colors.accentFill,
    elevation: 4,
  },
  pressed: { transform: [{ scale: 0.94 }] },
});
