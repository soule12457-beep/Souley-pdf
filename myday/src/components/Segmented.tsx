import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { colors, gutter, radius, spacing } from '@/theme';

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
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && styles.segmentSelected]}>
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

/** Filtres d'une liste sur une seule ligne, avec le nombre d'éléments. */
export function FilterTabs<T extends string>({ options, value, onChange }: FilterTabsProps<T>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.filters}
      contentContainerStyle={styles.filtersContent}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={[styles.filter, selected && styles.filterSelected]}>
            <AppText variant="label" style={{ color: selected ? colors.text : colors.textFaint }}>
              {option.label}
            </AppText>
            {!!option.count && (
              <AppText variant="caption" tabular style={{ color: selected ? colors.accent : colors.textFaint }}>
                {option.count}
              </AppText>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  segmented: { flexDirection: 'row', padding: 3, borderRadius: radius.md, backgroundColor: colors.card },
  segment: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  segmentSelected: { backgroundColor: colors.pressed },
  filters: { flexGrow: 0, flexShrink: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  filtersContent: { paddingHorizontal: gutter, gap: 18 },
  filter: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  filterSelected: { borderBottomColor: colors.accent },
});
