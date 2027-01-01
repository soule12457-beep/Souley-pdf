import { getSetting, setSetting } from '@/database/settings';
import type { Db } from '@/database/types';
import { toDayKey, type DayKey } from '@/utils/dates';

import { createBackup, isEmptyDatabase } from './backup';
import { deleteLocalCopy, listLocalCopies, pickFolder, writeLocalCopy, writeToFolder } from './backupStore';

/** Une copie par jour d'utilisation ; les plus anciennes sont retirées. */
const KEPT_COPIES = 7;
const FOLDER_KEY = 'backup_folder';
const EXPORT_KEY = 'last_export';
const SAFETY_COPY = 'avant-restauration.json';
const LOCAL_TAG = 'auto';

/** Dossier Android choisi par l'utilisateur, où les copies survivent à une désinstallation. */
export interface BackupFolder {
  uri: string;
  /** Propre à cette installation : elle ne touche jamais aux fichiers d'une installation précédente. */
  tag: string;
  lastAt: number | null;
  failed: boolean;
}

export async function getBackupFolder(db: Db): Promise<BackupFolder | null> {
  const saved = await getSetting(db, FOLDER_KEY);
  return saved ? (JSON.parse(saved) as BackupFolder) : null;
}

export const setBackupFolder = (db: Db, folder: BackupFolder | null) =>
  setSetting(db, FOLDER_KEY, folder && JSON.stringify(folder));

/** Nom lisible du dossier : « Documents/MyDay ». */
export function folderName(uri: string): string {
  const path = decodeURIComponent(uri.replace(/\/$/, '').split('/').at(-1) ?? '');
  return path.split(':').at(-1) || 'Mémoire du téléphone';
}

const copyName = (day: DayKey, tag: string) => `MyDay-${day}-${tag}.json`;
const copyPattern = (tag: string) => new RegExp(`^MyDay-(\\d{4}-\\d{2}-\\d{2})-${tag}\\.json$`);

/** Copies de cette installation en trop, en gardant les plus récentes. Les autres fichiers sont ignorés. */
export const expiredCopies = (names: string[], tag: string): string[] =>
  names.filter((name) => copyPattern(tag).test(name)).sort().reverse().slice(KEPT_COPIES);

export interface LocalCopy {
  name: string;
  /** null pour la copie faite juste avant une restauration. */
  day: DayKey | null;
}

/** Copies disponibles, la plus récente d'abord. */
export function listCopies(): LocalCopy[] {
  const names = listLocalCopies();
  const daily = names
    .flatMap((name) => copyPattern(LOCAL_TAG).exec(name)?.[1] ?? [])
    .sort()
    .reverse()
    .map((day) => ({ name: copyName(day, LOCAL_TAG), day }));
  return names.includes(SAFETY_COPY) ? [{ name: SAFETY_COPY, day: null }, ...daily] : daily;
}

/**
 * Met à jour la copie du jour, et celle du dossier choisi s'il y en a un.
 * Un dossier devenu inaccessible est signalé dans les réglages sans gêner le reste.
 */
export async function runAutoBackup(db: Db, now: Date): Promise<void> {
  if (await isEmptyDatabase(db)) return;
  const content = await createBackup(db, now);
  const day = toDayKey(now);
  await writeLocalCopy(copyName(day, LOCAL_TAG), content);
  expiredCopies(listLocalCopies(), LOCAL_TAG).forEach(deleteLocalCopy);

  const folder = await getBackupFolder(db);
  if (!folder) return;
  try {
    const { uri, tag } = folder;
    await writeToFolder(uri, copyName(day, tag), content, (names) => expiredCopies(names, tag));
    await setBackupFolder(db, { ...folder, lastAt: now.getTime(), failed: false });
  } catch (error) {
    console.warn('Dossier de sauvegarde inaccessible', error);
    await setBackupFolder(db, { ...folder, failed: true });
  }
}

/** Garde l'état actuel avant de le remplacer. Sans cette copie, la restauration ne doit pas commencer. */
export async function keepSafetyCopy(db: Db, now: Date): Promise<void> {
  if (!(await isEmptyDatabase(db))) await writeLocalCopy(SAFETY_COPY, await createBackup(db, now));
}

/** Fait choisir un dossier. Renvoie null si l'utilisateur renonce. */
export async function chooseBackupFolder(now: number): Promise<BackupFolder | null> {
  const uri = await pickFolder();
  if (uri === null) return null;
  return { uri, tag: now.toString(36).slice(-5), lastAt: null, failed: false };
}

export async function getLastExport(db: Db): Promise<DayKey | null> {
  return getSetting(db, EXPORT_KEY);
}

export const setLastExport = (db: Db, day: DayKey) => setSetting(db, EXPORT_KEY, day);
