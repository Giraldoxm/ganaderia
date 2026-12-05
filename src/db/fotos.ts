import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Fotos de animales. En la base de datos solo se guarda el NOMBRE del archivo
 * (la ruta completa cambia entre celulares). Borrar una foto es lógico: el archivo
 * se conserva para que restaurar una copia anterior la recupere.
 */

export type Foto = {
  id: string;
  animal_id: string;
  archivo: string;
  principal: number;
  created_at: string;
};

const now = () => new Date().toISOString();

/** Subconsulta: archivo de la foto principal del animal con alias `a`. */
export const FOTO_PRINCIPAL_SQL = `(
  SELECT f.archivo FROM fotos f
  WHERE f.animal_id = a.id AND f.deleted_at IS NULL
  ORDER BY f.principal DESC, f.created_at
  LIMIT 1
)`;

export async function fotosDeAnimal(db: SQLiteDatabase, animalId: string) {
  return db.getAllAsync<Foto>(
    `SELECT id, animal_id, archivo, principal, created_at FROM fotos
     WHERE animal_id = ? AND deleted_at IS NULL
     ORDER BY principal DESC, created_at`,
    animalId
  );
}

/** Agrega fotos ya guardadas en disco. La primera foto de un animal queda como principal. */
export async function agregarFotos(db: SQLiteDatabase, animalId: string, archivos: string[]) {
  if (archivos.length === 0) return;
  const ts = now();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const hay = await txn.getFirstAsync<{ n: number }>(
      'SELECT COUNT(*) AS n FROM fotos WHERE animal_id = ? AND deleted_at IS NULL',
      animalId
    );
    let principal = !hay?.n;
    for (const archivo of archivos) {
      await txn.runAsync(
        `INSERT INTO fotos (id, animal_id, archivo, principal, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        randomUUID(),
        animalId,
        archivo,
        principal ? 1 : 0,
        ts,
        ts
      );
      principal = false;
    }
  });
}

/** Borra (lógicamente) una foto. Si era la principal, la siguiente pasa a serlo. */
export async function eliminarFoto(db: SQLiteDatabase, fotoId: string) {
  const ts = now();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const f = await txn.getFirstAsync<Foto>('SELECT * FROM fotos WHERE id = ?', fotoId);
    if (!f) return;
    await txn.runAsync('UPDATE fotos SET deleted_at = ?, principal = 0, updated_at = ? WHERE id = ?', ts, ts, fotoId);
    if (f.principal) {
      const sig = await txn.getFirstAsync<{ id: string }>(
        'SELECT id FROM fotos WHERE animal_id = ? AND deleted_at IS NULL ORDER BY created_at LIMIT 1',
        f.animal_id
      );
      if (sig) await txn.runAsync('UPDATE fotos SET principal = 1, updated_at = ? WHERE id = ?', ts, sig.id);
    }
  });
}

export async function marcarPrincipal(db: SQLiteDatabase, fotoId: string) {
  const ts = now();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const f = await txn.getFirstAsync<Foto>('SELECT * FROM fotos WHERE id = ?', fotoId);
    if (!f) return;
    await txn.runAsync(
      'UPDATE fotos SET principal = 0, updated_at = ? WHERE animal_id = ? AND principal = 1',
      ts,
      f.animal_id
    );
    await txn.runAsync('UPDATE fotos SET principal = 1, updated_at = ? WHERE id = ?', ts, fotoId);
  });
}

/** Nombres de archivo de todas las fotos registradas (para incluirlas en la copia de seguridad). */
export async function archivosDeFotos(db: SQLiteDatabase) {
  const rows = await db.getAllAsync<{ archivo: string }>('SELECT DISTINCT archivo FROM fotos WHERE deleted_at IS NULL');
  return rows.map((r) => r.archivo);
}
