import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { hapticSelect } from '@/services/haptics';
import { colors, gutter, radius, spacing, tint } from '@/theme';

import { HABIT_ICON_GROUPS, quickIcons } from './icons';

interface IconPickerProps {
  value: string;
  color: string;
  onChange: (name: string) => void;
}

interface IconGridProps extends IconPickerProps {
  icons: readonly { name: string; icon: IconName; label: string }[];
}

function IconGrid({ icons, value, color, onChange }: IconGridProps) {
  return (
    <View style={styles.icons}>
      {icons.map((icon) => {
        const active = value === icon.name;
        return (
          <Pressable
            key={icon.name}
            accessibilityRole="radio"
            aria-checked={active}
            accessibilityLabel={icon.label}
            onPress={() => {
              hapticSelect();
              onChange(icon.name);
            }}
            style={styles.iconCell}
          >
            <View style={[styles.icon, active && { backgroundColor: tint(color, 0.2), borderColor: color }]}>
              <Icon name={icon.icon} size={21} color={active ? color : colors.textMuted} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Icônes courantes sous la main, toutes les autres rangées par thème dans un panneau. */
export function IconPicker(props: IconPickerProps) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <IconGrid {...props} icons={quickIcons(props.value)} />
      <Button variant="ghost" icon="plus" label="Plus d'icônes" onPress={() => setOpen(true)} style={styles.more} />
      <Sheet visible={open} onClose={() => setOpen(false)} title="Choisir une icône">
        <ScrollView bounces={false}>
          {HABIT_ICON_GROUPS.map((group) => (
            <View key={group.title} style={styles.group}>
              <AppText variant="label" muted accessibilityRole="header" style={styles.title}>
                {group.title}
              </AppText>
              <IconGrid
                {...props}
                icons={group.icons}
                onChange={(name) => {
                  props.onChange(name);
                  setOpen(false);
                }}
              />
            </View>
          ))}
        </ScrollView>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  icons: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: gutter - 4 },
  iconCell: { width: `${100 / 6}%`, padding: 4 },
  icon: {
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.card,
  },
  more: { alignSelf: 'flex-start', marginLeft: gutter - spacing.sm },
  group: { paddingBottom: spacing.md },
  title: { paddingHorizontal: gutter, paddingVertical: spacing.sm },
});
