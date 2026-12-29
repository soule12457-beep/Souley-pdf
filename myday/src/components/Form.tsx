import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { colors, itemColors, radius, spacing, touchTarget } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';

const HEADER_HEIGHT = 56;

interface FormScreenProps {
  children: ReactNode;
  canSave: boolean;
  onSave: () => void;
  onDelete?: () => void;
}

/** Formulaire défilant ; les boutons restent visibles au-dessus du clavier. */
export function FormScreen({ children, canSave, onSave, onDelete }: FormScreenProps) {
  const insets = useSafeAreaInsets();
  // La barre de navigation Android est cachée derrière le clavier : inutile de lui garder une place.
  const bottomInset = useKeyboardVisible() ? 0 : insets.bottom;
  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={insets.top + HEADER_HEIGHT}
      style={styles.root}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {children}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: bottomInset + spacing.md }]}>
        {onDelete && <Button variant="danger" icon="trash-outline" label="Supprimer" onPress={onDelete} />}
        <Button label="Enregistrer" disabled={!canSave} onPress={onSave} style={styles.save} />
      </View>
    </KeyboardAvoidingView>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <AppText variant="label" muted>
        {label}
      </AppText>
      {children}
      {hint && (
        <AppText variant="caption" muted>
          {hint}
        </AppText>
      )}
    </View>
  );
}

export function TextField({ label, multiline, ...props }: TextInputProps & { label: string }) {
  return (
    <Field label={label}>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.accent}
        cursorColor={colors.accent}
        maxFontSizeMultiplier={1.4}
        multiline={multiline}
        style={[styles.input, multiline && styles.multiline]}
        {...props}
      />
    </Field>
  );
}

export function ColorField({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <Field label="Couleur">
      <View style={styles.swatches}>
        {itemColors.map((color) => (
          <Pressable
            key={color.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === color.value }}
            accessibilityLabel={color.label}
            onPress={() => onChange(color.value)}
            style={[styles.swatch, { backgroundColor: color.value }]}>
            {value === color.value && <Ionicons name="checkmark" size={22} color={colors.background} />}
          </Pressable>
        ))}
      </View>
    </Field>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.xl, width: '100%', maxWidth: 640, alignSelf: 'center' },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  save: { flex: 1 },
  field: { gap: spacing.sm },
  input: {
    minHeight: touchTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    color: colors.text,
    fontSize: 16,
  },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  swatch: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
