import Constants from 'expo-constants';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';

import { AppText } from '@/components/AppText';
import { FieldTitle } from '@/components/Form';
import { Icon } from '@/components/Icon';
import { ListRow, RowGroup } from '@/components/ListRow';
import { confirmAction, showToast } from '@/components/Overlays';
import { StackScreen } from '@/components/Screen';
import { useMutation } from '@/hooks/useData';
import { BackupError, createBackup, parseBackup, restoreBackup } from '@/services/backup';
import { pickTextFile, shareTextFile } from '@/services/backupFile';
import { getChipStatus, openChipSettings, type ChipStatus } from '@/services/liveTimer';
import {
  getNotificationStatus, requestNotificationPermission, type NotificationStatus,
} from '@/services/notifications';
import { colors, gutter, spacing } from '@/theme';
import { toDayKey } from '@/utils/dates';

const STATUS_TEXT: Record<NotificationStatus, string> = {
  granted: 'Autorisées',
  denied: 'Bloquées. Touche ici pour ouvrir les réglages Android.',
  undetermined: 'Touche ici pour recevoir tes rappels et la fin des sessions Focus.',
  unsupported: "Disponibles seulement dans l'application Android.",
};

const CHIP_TEXT: Record<ChipStatus, string> = {
  allowed: 'Autorisé dans la barre d’état et sur l’écran verrouillé.',
  blocked: 'Bloqué. Touche ici pour l’autoriser dans les réglages Android.',
};

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const mutate = useMutation();
  const [status, setStatus] = useState<NotificationStatus | null>(null);
  const [chip, setChip] = useState(getChipStatus);
  const refresh = useCallback(() => {
    void getNotificationStatus().then((next) => {
      setStatus(next);
      setChip(getChipStatus());
    });
  }, []);

  useEffect(() => {
    refresh();
    // L'autorisation a pu changer dans les réglages Android.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const openNotifications = () => {
    if (status === 'undetermined') void requestNotificationPermission().then(setStatus);
    else if (status !== 'unsupported') void Linking.openSettings();
  };

  const exportData = async () => {
    try {
      const now = new Date();
      await shareTextFile(`MyDay-${toDayKey(now)}.json`, await createBackup(db, now));
    } catch (error) {
      console.warn(error);
      showToast({ tone: 'error', text: "La sauvegarde n'a pas pu être créée." });
    }
  };

  const importData = async () => {
    try {
      const content = await pickTextFile();
      if (content === null) return;
      const backup = parseBackup(content);
      confirmAction({
        title: 'Restaurer cette sauvegarde ?',
        message: `Elle date du ${new Date(backup.exportedAt).toLocaleDateString('fr-FR')}. Toutes les données actuelles de MyDay seront remplacées.`,
        confirmLabel: 'Restaurer',
        onConfirm: () =>
          void mutate((database) => restoreBackup(database, backup)).then((done) => {
            if (done) showToast({ text: 'Données restaurées' });
          }),
      });
    } catch (error) {
      showToast({
        tone: 'error',
        text: error instanceof BackupError ? error.message : "Ce fichier n'a pas pu être lu.",
      });
    }
  };

  return (
    <StackScreen>
      <View style={styles.section}>
        <FieldTitle>Notifications</FieldTitle>
        <RowGroup>
          <ListRow
            icon={status === 'denied' ? 'bell-off' : 'bell'}
            label="Rappels"
            detail={status ? STATUS_TEXT[status] : undefined}
            onPress={openNotifications}
            right={status === 'granted' ? <Icon name="check" color={colors.success} /> : undefined}
          />
          {chip && (
            <ListRow
              icon="timer"
              label="Minuteur en direct"
              detail={CHIP_TEXT[chip]}
              onPress={openChipSettings}
              right={chip === 'allowed' ? <Icon name="check" color={colors.success} /> : undefined}
            />
          )}
        </RowGroup>
      </View>
      <View style={styles.section}>
        <FieldTitle>Tes données</FieldTitle>
        <RowGroup>
          <ListRow
            icon="upload"
            label="Sauvegarder mes données"
            detail="Crée un fichier à garder en lieu sûr."
            onPress={() => void exportData()}
          />
          <ListRow
            icon="download"
            label="Restaurer une sauvegarde"
            detail="Remplace les données actuelles."
            onPress={() => void importData()}
          />
        </RowGroup>
        <AppText variant="caption" muted style={styles.note}>
          {"Tout reste sur ce téléphone, sans compte ni envoi sur internet. Désinstaller l'application efface les données : pense à les sauvegarder avant."}
        </AppText>
      </View>
      <AppText variant="caption" style={styles.version}>
        MyDay {Constants.expoConfig?.version}
      </AppText>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: spacing.lg },
  note: { paddingHorizontal: gutter, paddingTop: spacing.md },
  version: { paddingTop: spacing.xxl, textAlign: 'center', color: colors.textFaint },
});
