import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

/**
 * Ejecuta `fn` en una transacción: si algo falla, no queda nada a medias.
 * En el celular es exclusiva (nada más se mete en medio). En el navegador expo-sqlite no la
 * soporta, pero ahí todas las consultas pasan en orden por un solo hilo, así que basta una normal.
 */
export async function transaccion(db: SQLiteDatabase, fn: (txn: SQLiteDatabase) => Promise<void>) {
  if (Platform.OS === 'web') return db.withTransactionAsync(() => fn(db));
  return db.withExclusiveTransactionAsync(fn);
}
