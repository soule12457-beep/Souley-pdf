import { Directory, File, Paths } from 'expo-file-system';

/** Copies gardées dans l'espace privé de MyDay. */
const localFolder = () => {
  const folder = new Directory(Paths.document, 'sauvegardes');
  if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
  return folder;
};
const localFiles = () => localFolder().list().filter((item): item is File => item instanceof File);

export const listLocalCopies = (): string[] => localFiles().map((file) => file.name);

export const readLocalCopy = (name: string): Promise<string> => new File(localFolder(), name).text();

export async function writeLocalCopy(name: string, content: string): Promise<void> {
  // Écrit à côté puis renommé : une copie interrompue n'abîme jamais la précédente.
  const draft = new File(localFolder(), `${name}.tmp`);
  await draft.write(content);
  await draft.move(new File(localFolder(), name), { overwrite: true });
}

export const deleteLocalCopy = (name: string): void => new File(localFolder(), name).delete();

/** Ouvre le choix d'un dossier Android ; MyDay garde le droit d'y écrire. null si l'utilisateur renonce. */
export async function pickFolder(): Promise<string | null> {
  try {
    return (await Directory.pickDirectoryAsync()).uri;
  } catch (error) {
    if (/cancel/i.test(String(error))) return null;
    throw error;
  }
}

/** Remplace `name` dans le dossier choisi, puis retire les fichiers que `expired` désigne. */
export async function writeToFolder(
  uri: string,
  name: string,
  content: string,
  expired: (names: string[]) => string[],
): Promise<void> {
  const folder = new Directory(uri);
  const files = folder.list().filter((item): item is File => item instanceof File);
  files.find((file) => file.name === name)?.delete();
  await folder.createFile(name, 'application/json').write(content);
  const old = new Set(expired(files.map((file) => file.name)));
  for (const file of files) if (old.has(file.name) && file.name !== name) file.delete();
}
