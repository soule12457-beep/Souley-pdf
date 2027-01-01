import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Ouvre le menu de partage Android : enregistrer dans Drive, s'envoyer le fichier, etc. */
export async function shareTextFile(name: string, content: string): Promise<void> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Enregistrer la sauvegarde' });
}

/** Contenu du fichier choisi, ou null si l'utilisateur renonce. */
export async function pickTextFile(): Promise<string | null> {
  // Certains gestionnaires de fichiers ne reconnaissent pas le JSON : le contenu est vérifié ensuite.
  const picked = await File.pickFileAsync();
  return picked.canceled ? null : picked.result.text();
}
