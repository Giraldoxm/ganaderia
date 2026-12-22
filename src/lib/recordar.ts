import type { SQLiteDatabase } from 'expo-sqlite';

import { getConfig, setConfig } from '@/db/respaldo';

/**
 * Recordar lo último que se usó en un formulario (potrero, raza, turno…) para llenarlo solo
 * la próxima vez. Es una preferencia de este aparato: no se sincroniza.
 */
const clave = (k: string) => `ultimo_${k}`;

export async function recordado(db: SQLiteDatabase, k: string) {
  return getConfig(db, clave(k));
}

export async function recordar(db: SQLiteDatabase, k: string, valor: string | null | undefined) {
  if (valor === null || valor === undefined || valor === '') {
    await db.runAsync('DELETE FROM config WHERE clave = ?', clave(k));
  } else {
    await setConfig(db, clave(k), valor);
  }
}
