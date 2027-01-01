import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/theme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
  dotColor?: string;
  /** Affiche une croix qui retire la valeur. */
  onClear?: () => void;
}

export function Chip({ label, selected, onPress, icon, dotColor, onClear }: ChipProps) {
  return (
    <View style={[styles.chip, selected && styles.selected]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        hitSlop={{ top: 5, bottom: 5 }}
        onPress={onPress}
        style={({ pressed }) => [styles.main, onClear && styles.mainWithClear, pressed && styles.pressed]}
      >
        {icon && <Icon name={icon} size={16} color={selected ? colors.accent : colors.textMuted} />}
        {dotColor && <View style={[styles.dot, { backgroundColor: dotColor }]} />}
        <AppText
          variant="label"
          muted={!selected}
          numberOfLines={1}
          style={[styles.text, selected && styles.selectedText]}
        >
          {label}
        </AppText>
      </Pressable>
      {onClear && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Retirer ${label}`}
          hitSlop={{ top: 5, bottom: 5, right: 4 }}
          onPress={onClear}
          style={styles.clear}
        >
          <Icon name="x" size={14} color={colors.accent} />
        </Pressable>
      )}
    </View>
  );
}

interface ChipGroupProps<T> {
  options: readonly { value: T; label: string; color?: string }[];
  value: T;
  onChange: (value: T) => void;
  align?: 'center' | 'left';
}

/** Choix unique parmi quelques options, sur plusieurs lignes si l'écran est étroit. */
export function ChipGroup<T extends string | number | null>({
  options,
  value,
  onChange,
  align = 'center',
}: ChipGroupProps<T>) {
  return (
    <View style={[styles.group, align === 'left' && styles.left]}>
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
  group: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  left: { justifyContent: 'flex-start' },
  chip: {
    minHeight: 38,
    maxWidth: 220,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.cardRaised,
  },
  selected: { backgroundColor: colors.accentSoft },
  main: {
    minHeight: 38,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
  },
  mainWithClear: { paddingRight: spacing.xs },
  clear: { height: 38, width: 28, alignItems: 'center', justifyContent: 'center' },
  text: { flexShrink: 1 },
  selectedText: { color: colors.accent },
  pressed: { opacity: 0.7 },
  dot: { width: 8, height: 8, borderRadius: radius.full },
});
