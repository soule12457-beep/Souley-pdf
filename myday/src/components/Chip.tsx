import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/theme';

import { AppText } from './AppText';

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  dotColor?: string;
}

export function Chip({ label, selected, onPress, dotColor }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={{ top: 4, bottom: 4 }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.selected, pressed && styles.pressed]}>
      {dotColor && <View style={[styles.dot, { backgroundColor: dotColor }]} />}
      <AppText variant="label" muted={!selected} numberOfLines={1} style={selected && styles.selectedText}>
        {label}
      </AppText>
    </Pressable>
  );
}

interface ChipGroupProps<T> {
  options: readonly { value: T; label: string; color?: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** Choix unique parmi quelques options, sur plusieurs lignes si l'écran est étroit. */
export function ChipGroup<T extends string | number | null>({ options, value, onChange }: ChipGroupProps<T>) {
  return (
    <View style={styles.group}>
      {options.map((option) => (
        <Chip
          key={String(option.value)}
          label={option.label}
          dotColor={option.color}
          selected={option.value === value}
          onPress={() => onChange(option.value)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 40,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: colors.cardRaised,
  },
  selected: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  selectedText: { color: colors.accent },
  pressed: { opacity: 0.7 },
  dot: { width: 10, height: 10, borderRadius: radius.full },
});
