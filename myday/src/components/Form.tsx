import type { ComponentRef, ReactNode, Ref } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { colors, fonts, gutter, spacing } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import { ColorGrid } from './ColorGrid';

const HEADER_HEIGHT = 56;

interface FormScreenProps {
  children: ReactNode;
  canSave: boolean;
  onSave: () => void;
  saveLabel?: string;
  onDelete?: () => void;
}

/** Formulaire défilant ; les boutons restent visibles au-dessus du clavier. */
export function FormScreen({ children, canSave, onSave, saveLabel = 'Enregistrer', onDelete }: FormScreenProps) {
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
        {onDelete && <Button variant="danger" icon="trash-2" label="Supprimer" onPress={onDelete} />}
        <Button label={saveLabel} disabled={!canSave} onPress={onSave} style={styles.save} />
      </View>
    </KeyboardAvoidingView>
  );
}

const inputProps = {
  placeholderTextColor: colors.textFaint,
  selectionColor: colors.accentFill,
  cursorColor: colors.accent,
  maxFontSizeMultiplier: 1.3,
} as const;

/** Titre de l'élément, en grand et sans cadre. */
export function TitleField({ label, ...props }: TextInputProps & { label: string }) {
  return <TextInput accessibilityLabel={label} {...inputProps} style={styles.titleInput} {...props} />;
}

/** Texte libre sans cadre, pour les notes et descriptions. */
export function NotesField({ label, ...props }: TextInputProps & { label: string }) {
  return <TextInput accessibilityLabel={label} multiline {...inputProps} style={styles.notesInput} {...props} />;
}

export function PlainInput({
  label,
  style,
  ...props
}: TextInputProps & { label: string; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  return <TextInput accessibilityLabel={label} {...inputProps} style={[styles.plainInput, style]} {...props} />;
}

export function FieldTitle({ children }: { children: string }) {
  return (
    <AppText variant="label" muted style={styles.fieldTitle}>
      {children}
    </AppText>
  );
}

export function Hint({ children, tone }: { children: string; tone?: 'danger' | 'warning' }) {
  return (
    <AppText
      variant="caption"
      muted
      accessibilityLiveRegion="polite"
      style={[styles.hint, tone && { color: colors[tone] }]}>
      {children}
    </AppText>
  );
}

export function ColorField({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <View>
      <FieldTitle>Couleur</FieldTitle>
      <ColorGrid value={value} onChange={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.lg, paddingBottom: spacing.xl, width: '100%', maxWidth: 640, alignSelf: 'center' },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  save: { flex: 1 },
  titleInput: {
    paddingHorizontal: gutter,
    paddingTop: spacing.sm,
    paddingBottom: 0,
    fontFamily: fonts.semibold,
    fontSize: 22,
    letterSpacing: -0.4,
    color: colors.text,
  },
  notesInput: {
    minHeight: 48,
    paddingHorizontal: gutter,
    paddingVertical: spacing.xs,
    textAlignVertical: 'top',
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textMuted,
  },
  plainInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingVertical: spacing.sm,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.text,
  },
  fieldTitle: { paddingHorizontal: gutter, paddingBottom: spacing.sm },
  hint: { paddingHorizontal: gutter, marginTop: -spacing.sm },
});
