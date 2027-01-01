import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, spacing, touchTarget } from '@/theme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

interface ButtonProps {
  label: string;
  onPress: () => void;
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

const TEXT_COLORS = {
  primary: colors.onAccent, secondary: colors.text, danger: colors.danger, ghost: colors.accent,
} as const;

export function Button({ label, onPress, icon, variant = 'primary', disabled = false, style }: ButtonProps) {
  const color = disabled ? colors.textFaint : TEXT_COLORS[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[variant],
        style,
        pressed && styles.pressed,
        disabled && variant !== 'ghost' && styles.disabled,
      ]}>
      {icon && <Icon name={icon} size={18} color={color} />}
      <AppText variant="label" numberOfLines={2} style={[styles.label, { color }]}>
        {label}
      </AppText>
    </Pressable>
  );
}

interface IconButtonProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  size?: number;
  disabled?: boolean;
}

export function IconButton({ icon, label, onPress, color = colors.textMuted, size = 21, disabled }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && styles.iconPressed]}>
      <Icon name={icon} size={size} color={disabled ? colors.borderStrong : color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  primary: { backgroundColor: colors.accentFill },
  secondary: { backgroundColor: colors.cardRaised },
  danger: { backgroundColor: colors.dangerSoft },
  ghost: { paddingHorizontal: spacing.sm },
  label: { flexShrink: 1, textAlign: 'center' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.985 }] },
  disabled: { backgroundColor: colors.cardRaised },
  iconButton: {
    width: 44,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  iconPressed: { backgroundColor: colors.cardRaised },
});
