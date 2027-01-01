import { Pressable, StyleSheet, View } from 'react-native';

import { hapticSelect } from '@/services/haptics';
import { colors, gutter, itemColors, radius } from '@/theme';

import { Icon } from './Icon';
import { Sheet } from './Sheet';

interface ColorGridProps {
  value: string;
  onChange: (color: string) => void;
}

/** Toutes les couleurs, six par ligne. */
export function ColorGrid({ value, onChange }: ColorGridProps) {
  return (
    <View accessibilityRole="radiogroup" style={styles.grid}>
      {itemColors.map((color) => {
        const selected = value === color.value;
        return (
          <Pressable
            key={color.value}
            accessibilityRole="radio"
            aria-checked={selected}
            accessibilityLabel={color.label}
            onPress={() => {
              hapticSelect();
              onChange(color.value);
            }}
            style={styles.cell}
          >
            <View style={[styles.ring, { borderColor: selected ? color.value : 'transparent' }]}>
              <View style={[styles.fill, { backgroundColor: color.value }]}>
                {selected && <Icon name="check" size={18} color={colors.onAccent} />}
              </View>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export const colorName = (value: string) => itemColors.find((color) => color.value === value)?.label ?? 'Autre';

interface ColorSheetProps extends ColorGridProps {
  visible: boolean;
  onClose: () => void;
}

export function ColorSheet({ visible, onClose, value, onChange }: ColorSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Couleur">
      <ColorGrid
        value={value}
        onChange={(color) => {
          onChange(color);
          onClose();
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: gutter - 8, width: '100%', maxWidth: 420 },
  cell: { width: `${100 / 6}%`, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  ring: { padding: 3, borderWidth: 2, borderRadius: radius.full },
  fill: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
});
