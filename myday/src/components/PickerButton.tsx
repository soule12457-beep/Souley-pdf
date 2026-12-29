import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, spacing, touchTarget } from '@/theme';

import { AppText } from './AppText';
import { IconButton, type IconName } from './Button';

interface PickerButtonProps {
  icon: IconName;
  label: string;
  /** Texte de la valeur choisie, ou null si rien n'est choisi. */
  value: string | null;
  placeholder: string;
  onPress: () => void;
  onClear?: () => void;
}

export function PickerButton({ icon, label, value, placeholder, onPress, onClear }: PickerButtonProps) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} : ${value ?? placeholder}`}
        onPress={onPress}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Ionicons name={icon} size={20} color={value ? colors.accent : colors.textMuted} />
        <AppText muted={!value} style={styles.text}>
          {value ?? placeholder}
        </AppText>
      </Pressable>
      {value && onClear && <IconButton icon="close" label={`Retirer : ${label}`} onPress={onClear} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  button: {
    flex: 1,
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  pressed: { backgroundColor: colors.cardRaised },
  text: { flex: 1 },
});
