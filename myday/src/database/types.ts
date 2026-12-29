import type { SQLiteDatabase } from 'expo-sqlite';

/** Partie de SQLite utilisée par l'application (remplaçable par une vraie base Node dans les tests). */
export type Db = Pick<
  SQLiteDatabase,
  'execAsync' | 'runAsync' | 'getFirstAsync' | 'getAllAsync' | 'withTransactionAsync'
>;
