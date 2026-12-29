import { useEffect, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { colors, durations, gutter, radius, spacing } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

/** Petit magasin partagé : permet d'afficher un message ou une question depuis n'importe où. */
function createStore<T>() {
  let current: T | null = null;
  const listeners = new Set<() => void>();
  return {
    set: (value: T | null) => {
      current = value;
      listeners.forEach((listener) => listener());
    },
    get: () => current,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

interface ToastMessage {
  text: string;
  tone?: 'info' | 'error';
  action?: { label: string; onPress: () => void };
}

interface Confirmation {
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
}

const toastStore = createStore<ToastMessage>();
const confirmStore = createStore<Confirmation>();

/** Message bref en bas de l'écran, avec une action facultative comme « Annuler ». */
export const showToast = (message: ToastMessage) => toastStore.set(message);

/** Demande une confirmation avant une action importante. */
export const confirmAction = (confirmation: Confirmation) => confirmStore.set(confirmation);

export const confirmDelete = (title: string, message: string, onConfirm: () => void) =>
  confirmAction({ title, message, confirmLabel: 'Supprimer', onConfirm });

const TOAST_MS = 4000;
/** Plus long quand on peut annuler, pour laisser le temps de réagir. */
const TOAST_WITH_ACTION_MS = 7000;
/** Le message reste au-dessus de la barre d'onglets et du bouton d'ajout. */
const TOAST_BOTTOM = 76;

function Toast() {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardVisible();
  const toast = useSyncExternalStore(toastStore.subscribe, toastStore.get, toastStore.get);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => toastStore.set(null), toast.action ? TOAST_WITH_ACTION_MS : TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  const { action } = toast;
  return (
    <View
      pointerEvents="box-none"
      // En haut quand le clavier est ouvert : il recouvrirait le message.
      style={[styles.toastArea, keyboard ? { top: insets.top + spacing.sm } : { bottom: insets.bottom + TOAST_BOTTOM }]}>
      <Animated.View
        key={toast.text}
        entering={FadeInDown.duration(durations.normal)}
        exiting={FadeOutDown.duration(durations.fast)}
        accessibilityLiveRegion="polite"
        style={styles.toast}>
        {toast.tone === 'error' && <Icon name="triangle-alert" size={18} color={colors.danger} />}
        <AppText variant="label" style={styles.toastText}>
          {toast.text}
        </AppText>
        {action && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action.label}
            hitSlop={8}
            onPress={() => {
              toastStore.set(null);
              action.onPress();
            }}
            style={styles.toastAction}>
            <AppText variant="label" style={{ color: colors.accent }}>
              {action.label}
            </AppText>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}

function ConfirmDialog() {
  const confirmation = useSyncExternalStore(confirmStore.subscribe, confirmStore.get, confirmStore.get);
  const close = () => confirmStore.set(null);
  if (!confirmation) return null;
  return (
    <Sheet visible onClose={close} title={confirmation.title}>
      <View style={styles.dialog}>
        {confirmation.message && <AppText muted>{confirmation.message}</AppText>}
        <View style={styles.dialogActions}>
          <Button
            variant="secondary"
            label={confirmation.cancelLabel ?? 'Annuler'}
            onPress={close}
            style={styles.dialogButton}
          />
          <Button
            variant="danger"
            label={confirmation.confirmLabel}
            onPress={() => {
              close();
              confirmation.onConfirm();
            }}
            style={styles.dialogButton}
          />
        </View>
      </View>
    </Sheet>
  );
}

/** À placer une seule fois, au-dessus de la navigation. */
export function Overlays() {
  return (
    <>
      <Toast />
      <ConfirmDialog />
    </>
  );
}

const styles = StyleSheet.create({
  toastArea: { position: 'absolute', left: spacing.md, right: spacing.md, alignItems: 'center' },
  toast: {
    width: '100%',
    maxWidth: 520,
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.pressed,
    elevation: 6,
  },
  toastText: { flex: 1 },
  toastAction: { minHeight: 36, justifyContent: 'center', paddingHorizontal: spacing.md },
  dialog: { gap: spacing.xl, paddingHorizontal: gutter, paddingBottom: spacing.sm },
  dialogActions: { flexDirection: 'row', gap: spacing.md },
  dialogButton: { flex: 1 },
});
