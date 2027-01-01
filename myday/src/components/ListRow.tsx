import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { hapticSelect } from '@/services/haptics';
import { colors, radius, spacing } from '@/theme';

import { AppText } from './AppText';
import { IconButton } from './Button';
import { Icon, type IconName } from './Icon';

/** Regroupe des lignes liées sur une même surface. */
export function RowGroup({ children }: { children: ReactNode }) {
  return <View style={styles.group}>{children}</View>;
}

interface ListRowProps {
  icon?: IconName;
  iconColor?: string;
  label: string;
  detail?: string;
  onPress: () => void;
  right?: ReactNode;
  danger?: boolean;
}

export function ListRow({ icon, iconColor = colors.textMuted, label, detail, onPress, right, danger }: ListRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {icon && <Icon name={icon} color={danger ? colors.danger : iconColor} />}
      <View style={styles.text}>
        <AppText numberOfLines={2} style={danger && { color: colors.danger }}>
          {label}
        </AppText>
        {detail && (
          <AppText variant="caption" muted numberOfLines={3}>
            {detail}
          </AppText>
        )}
      </View>
      {right ?? <Icon name="chevron-right" size={18} color={colors.textFaint} />}
    </Pressable>
  );
}

interface PropertyRowProps {
  icon: IconName;
  label: string;
  /** Texte de la valeur choisie, ou null si rien n'est choisi. */
  value: string | null;
  placeholder?: string;
  valueColor?: string;
  /** Pastille à la place de l'icône, pour une couleur. */
  dotColor?: string;
  onPress: () => void;
  onClear?: () => void;
}

/** Ligne d'un formulaire : le nom à gauche, la valeur choisie à droite. */
export function PropertyRow({
  icon,
  label,
  value,
  placeholder = 'Aucun',
  valueColor = colors.accent,
  dotColor,
  onPress,
  onClear,
}: PropertyRowProps) {
  const clearable = value !== null && onClear !== undefined;
  return (
    <View style={styles.property}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} : ${value ?? placeholder}`}
        onPress={onPress}
        style={({ pressed }) => [styles.propertyMain, clearable && styles.withClear, pressed && styles.pressed]}
      >
        {dotColor ? (
          <View style={[styles.dot, { backgroundColor: dotColor }]} />
        ) : (
          <Icon name={icon} size={19} color={value ? colors.text : colors.textFaint} />
        )}
        <AppText>{label}</AppText>
        <AppText
          variant="label"
          numberOfLines={1}
          style={[styles.value, { color: value ? valueColor : colors.textFaint }]}
        >
          {value ?? placeholder}
        </AppText>
      </Pressable>
      {clearable && <IconButton icon="x" size={17} label={`Retirer : ${label}`} onPress={onClear} />}
    </View>
  );
}

interface SwitchRowProps {
  icon: IconName;
  label: string;
  detail?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

/** Ligne avec un interrupteur ; toute la ligne se touche. */
export function SwitchRow({ icon, label, detail, value, onChange }: SwitchRowProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      aria-checked={value}
      onPress={() => {
        hapticSelect();
        onChange(!value);
      }}
      style={({ pressed }) => [styles.switchRow, pressed && styles.pressed]}
    >
      <Icon name={icon} size={19} color={value ? colors.text : colors.textFaint} />
      <View style={styles.text}>
        <AppText>{label}</AppText>
        {detail && (
          <AppText variant="caption" muted>
            {detail}
          </AppText>
        )}
      </View>
      {/* Toute la ligne est le bouton : l'interrupteur ne fait que montrer l'état. */}
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" aria-hidden>
        <Switch
          value={value}
          trackColor={{ true: colors.accentFill, false: colors.pressed }}
          thumbColor={value ? colors.onAccent : colors.textMuted}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  group: {
    marginHorizontal: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  text: { flex: 1 },
  pressed: { backgroundColor: colors.cardRaised },
  property: { flexDirection: 'row', alignItems: 'center' },
  propertyMain: {
    flex: 1,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  dot: { width: 19, height: 19, borderRadius: radius.full },
  withClear: { paddingRight: 0 },
  value: { flex: 1, textAlign: 'right' },
});
