import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { AppText } from '@/components/AppText';
import { ListRow, RowGroup } from '@/components/ListRow';
import { confirmAction, showToast } from '@/components/Overlays';
import { OptionSheet } from '@/components/Sheet';
import { enqueueWrite, useMutation, useQuery } from '@/hooks/useData';
import { useToday } from '@/hooks/useToday';
import {
  chooseBackupFolder, folderName, getBackupFolder, getLastExport, keepSafetyCopy, listCopies, runAutoBackup,
  setBackupFolder, setLastExport, type BackupFolder, type LocalCopy,
} from '@/services/autoBackup';
import { BackupError, createBackup, describeBackup, parseBackup, restoreBackup } from '@/services/backup';
import { pickTextFile, shareTextFile } from '@/services/backupFile';
import { readLocalCopy } from '@/services/backupStore';
import { gutter } from '@/theme';
import { formatDayMedium, formatDayShort, toDayKey, type DayKey } from '@/utils/dates';

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

function folderDetail(folder: BackupFolder | null | undefined, today: DayKey): string {
  if (!folder) return 'Garde une copie hors de MyDay, même si tu désinstalles l’application.';
  const name = folderName(folder.uri);
  if (folder.failed) return `« ${name} » est inaccessible. Touche ici pour choisir un autre dossier.`;
  return folder.lastAt ? `« ${name} » · ${lower(formatDayShort(toDayKey(new Date(folder.lastAt)), today))}` : `« ${name} »`;
}

/** Copies automatiques, fichier à partager et restauration. */
export function BackupSettings() {
  const db = useSQLiteContext();
  const mutate = useMutation();
  const today = useToday();
  const folder = useQuery(getBackupFolder);
  const lastExport = useQuery(getLastExport);
  const [copies, setCopies] = useState<LocalCopy[]>([]);
  const [panel, setPanel] = useState<'copies' | 'folder' | null>(null);
  const close = () => setPanel(null);

  const fail = (error: unknown, text: string) => {
    console.warn(error);
    showToast({ tone: 'error', text: error instanceof BackupError ? error.message : text });
  };

  const exportData = async () => {
    try {
      const now = new Date();
      await shareTextFile(`MyDay-${toDayKey(now)}.json`, await enqueueWrite(() => createBackup(db, now)));
      await mutate((database) => setLastExport(database, toDayKey(now)));
    } catch (error) {
      fail(error, "La sauvegarde n'a pas pu être créée.");
    }
  };

  const restore = async (read: () => Promise<string | null>) => {
    try {
      const content = await read();
      if (content === null) return;
      const backup = parseBackup(content);
      const date = new Date(backup.exportedAt);
      const origin = Number.isNaN(date.getTime()) ? '' : `Sauvegarde du ${date.toLocaleDateString('fr-FR')}. `;
      confirmAction({
        title: 'Restaurer cette sauvegarde ?',
        message: `${origin}Contenu : ${describeBackup(backup)}. Elle remplacera tes données actuelles, dont une copie sera gardée dans les copies automatiques.`,
        confirmLabel: 'Restaurer',
        onConfirm: () =>
          void mutate(async (database) => {
            await keepSafetyCopy(database, new Date());
            await restoreBackup(database, backup);
          }).then((done) => {
            if (done) showToast({ text: 'Données restaurées' });
          }),
      });
    } catch (error) {
      fail(error, "Ce fichier n'a pas pu être lu.");
    }
  };

  const showCopies = () => {
    try {
      const found = listCopies();
      if (found.length === 0) {
        showToast({ text: "Aucune copie pour l'instant : la première se fait en quittant l'application." });
        return;
      }
      setCopies(found);
      setPanel('copies');
    } catch (error) {
      fail(error, "Les copies n'ont pas pu être lues.");
    }
  };

  const chooseFolder = async () => {
    try {
      const chosen = await chooseBackupFolder(Date.now());
      if (!chosen) return;
      const saved = await mutate(async (database) => {
        await setBackupFolder(database, chosen);
        await runAutoBackup(database, new Date());
      });
      if (!saved) return;
      const failed = (await getBackupFolder(db))?.failed;
      showToast(
        failed
          ? { tone: 'error', text: "MyDay n'a pas pu écrire dans ce dossier. Choisis-en un autre." }
          : { text: `Copies enregistrées dans « ${folderName(chosen.uri)} »` },
      );
    } catch (error) {
      fail(error, "Ce dossier n'a pas pu être utilisé.");
    }
  };

  return (
    <>
      <RowGroup>
        <ListRow
          icon="history"
          label="Copies automatiques"
          detail="Une par jour d'utilisation, les 7 dernières. Touche pour revenir en arrière."
          onPress={showCopies}
        />
        {Platform.OS === 'android' && (
          <ListRow
            icon="folder"
            label="Dossier de sauvegarde"
            detail={folderDetail(folder, today)}
            onPress={() => (folder && !folder.failed ? setPanel('folder') : void chooseFolder())}
          />
        )}
      </RowGroup>
      <RowGroup>
        <ListRow
          icon="upload"
          label="Sauvegarder mes données"
          detail={
            lastExport
              ? `Dernier fichier : ${lower(formatDayShort(lastExport, today))}.`
              : 'Crée un fichier à garder en lieu sûr.'
          }
          onPress={() => void exportData()}
        />
        <ListRow
          icon="download"
          label="Restaurer une sauvegarde"
          detail="Choisis un fichier ; tu verras son contenu avant de confirmer."
          onPress={() => void restore(pickTextFile)}
        />
      </RowGroup>
      <AppText variant="caption" muted style={styles.note}>
        {
          "MyDay n'a pas accès à internet : tes données restent sur ce téléphone, sans compte. Seule la sauvegarde d'Android, si tu l'as activée avec ton compte Google, peut en garder une copie. Désinstaller l'application efface les données et les copies automatiques : choisis un dossier ou garde un fichier."
        }
      </AppText>

      <OptionSheet
        visible={panel === 'copies'}
        onClose={close}
        title="Restaurer une copie"
        options={copies.map(({ name, day }) => ({
          value: name,
          label: day ? formatDayMedium(day, today) : 'Juste avant la dernière restauration',
          icon: day ? ('calendar' as const) : ('rotate-ccw' as const),
        }))}
        onSelect={(name) => void restore(() => readLocalCopy(name))}
      />
      <OptionSheet
        visible={panel === 'folder'}
        onClose={close}
        title="Dossier de sauvegarde"
        options={[
          { value: 'change', label: 'Choisir un autre dossier', icon: 'folder' },
          { value: 'stop', label: 'Ne plus y enregistrer', icon: 'x' },
        ]}
        onSelect={(action) =>
          void (action === 'change' ? chooseFolder() : mutate((database) => setBackupFolder(database, null)))
        }
      />
    </>
  );
}

const styles = StyleSheet.create({ note: { paddingHorizontal: gutter } });
