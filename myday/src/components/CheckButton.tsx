import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet } from 'react-native';

import { colors, touchTarget } from '@/theme';

interface CheckButtonProps {
  checked: boolean;
  label: string;
  onToggle: () => void;
  color?: string;
}

export function CheckButton({ checked, label, onToggle, color = colors.accent }: CheckButtonProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => {
        // Certains téléphones n'ont pas de vibreur : l'action continue sans retour tactile.
        if (!checked) Haptics.selectionAsync().catch(() => undefined);
        onToggle();
      }}
      style={({ pressed }) => [styles.target, pressed && styles.pressed]}>
      <Ionicons
        name={checked ? 'checkmark-circle' : 'ellipse-outline'}
        size={28}
        color={checked ? color : colors.textMuted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
