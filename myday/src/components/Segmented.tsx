import { Pressable, StyleSheet, View } from 'react-native';

import { hapticSelect } from '@/services/haptics';
import { colors, spacing } from '@/theme';

import { AppText } from './AppText';

interface SegmentedProps<T extends string | number> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** Bascule entre deux ou trois vues d'un même écran. */
export function Segmented<T extends string | number>({ options, value, onChange }: SegmentedProps<T>) {
  return (
    <View accessibilityRole="tablist" style={styles.segmented}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => {
              hapticSelect();
              onChange(option.value);
            }}
            style={[styles.segment, selected && styles.segmentSelected]}
          >
            <AppText variant="label" muted={!selected} numberOfLines={1}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

interface FilterTabsProps<T extends string> {
  options: readonly { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
}

/** Filtres d'une liste : le nombre d'éléments et le nom, tous visibles sans faire défiler. */
export function FilterTabs<T extends string>({ options, value, onChange }: FilterTabsProps<T>) {
  return (
    <View style={styles.filters}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            onPress={() => {
              hapticSelect();
              onChange(option.value);
            }}
            style={({ pressed }) => [styles.filter, selected && styles.filterSelected, pressed && styles.filterPressed]}
          >
            <AppText
              variant="heading"
              tabular
              maxFontSizeMultiplier={1.2}
              style={{ color: selected ? colors.accent : colors.textMuted }}
            >
              {option.count ?? ' '}
            </AppText>
            <AppText
              variant="caption"
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.1}
              style={[styles.filterLabel, { color: selected ? colors.text : colors.textMuted }]}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  segmented: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.outline,
  },
  segment: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  segmentSelected: { backgroundColor: colors.pressed },
  filters: { flexDirection: 'row', gap: spacing.sm - 2, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  filter: {
    flex: 1,
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.card,
  },
  filterSelected: { borderColor: colors.accentFill, backgroundColor: colors.accentSoft },
  filterPressed: { opacity: 0.75 },
  filterLabel: { fontSize: 12 },
});
