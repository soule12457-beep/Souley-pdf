// Aperçu web de développement : les copies vont dans le stockage du navigateur.
const PREFIX = 'myday-copie:';

export const listLocalCopies = (): string[] =>
  Object.keys(localStorage).flatMap((key) => (key.startsWith(PREFIX) ? [key.slice(PREFIX.length)] : []));

export const readLocalCopy = async (name: string): Promise<string> => localStorage.getItem(PREFIX + name) ?? '';

export const writeLocalCopy = async (name: string, content: string): Promise<void> =>
  localStorage.setItem(PREFIX + name, content);

export const deleteLocalCopy = (name: string): void => localStorage.removeItem(PREFIX + name);

/** Les navigateurs ne proposent pas ce choix. */
export const pickFolder = async (): Promise<string | null> => null;

export const writeToFolder = async (): Promise<void> => undefined;
