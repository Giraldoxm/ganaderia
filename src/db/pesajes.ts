import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { Animal } from '@/db/animales';
import { addDays, today, type Categoria } from '@/lib/domain';
import { resumirPesajes, type Pesaje, type ResumenPeso, type TipoPesaje } from '@/lib/pesajes';
import { transaccion } from '@/db/transaccion';

const now = () => new Date().toISOString();

/**
 * Guarda los pesos de una jornada (uno o varios animales) de forma atómica.
 * Si el animal ya tiene un pesaje esa fecha, se actualiza; si el valor viene vacío (null), se borra.
 */
export async function guardarPesajes(
  db: SQLiteDatabase,
  fecha: string,
  tipo: TipoPesaje,
  pesos: Record<string, number | null>
) {
  const ts = now();
  await transaccion(db, async (txn) => {
    for (const [animalId, peso] of Object.entries(pesos)) {
      const prev = await txn.getFirstAsync<{ id: string; peso_kg: number; tipo: string }>(
        'SELECT id, peso_kg, tipo FROM pesajes WHERE animal_id = ? AND fecha = ? AND deleted_at IS NULL',
        animalId,
        fecha
      );
      if (peso === null) {
        if (prev) await txn.runAsync('UPDATE pesajes SET deleted_at = ?, updated_at = ? WHERE id = ?', ts, ts, prev.id);
      } else if (prev) {
        if (prev.peso_kg !== peso || prev.tipo !== tipo) {
          await txn.runAsync(
            'UPDATE pesajes SET peso_kg = ?, tipo = ?, updated_at = ? WHERE id = ?',
            peso,
            tipo,
            ts,
            prev.id
          );
        }
      } else {
        await txn.runAsync(
          `INSERT INTO pesajes (id, animal_id, fecha, peso_kg, tipo, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          randomUUID(),
          animalId,
          fecha,
          peso,
          tipo,
          ts,
          ts
        );
      }
    }
  });
}

export async function eliminarPesaje(db: SQLiteDatabase, id: string) {
  const ts = now();
  await db.runAsync('UPDATE pesajes SET deleted_at = ?, updated_at = ? WHERE id = ?', ts, ts, id);
}

export async function pesajesDeAnimal(db: SQLiteDatabase, animalId: string) {
  return db.getAllAsync<Pesaje>(
    'SELECT * FROM pesajes WHERE animal_id = ? AND deleted_at IS NULL ORDER BY fecha, created_at',
    animalId
  );
}

export type AnimalPeso = Pick<Animal, 'id' | 'arete' | 'nombre' | 'sexo' | 'categoria' | 'fecha_nacimiento'> & {
  resumen: ResumenPeso;
  /** Peso ya registrado en la fecha consultada (para editar). */
  pesoEnFecha: number | null;
  tipoEnFecha: TipoPesaje | null;
};

/** Animales activos con su resumen de pesos. `fecha` permite precargar lo registrado ese día. */
export async function animalesConPeso(
  db: SQLiteDatabase,
  opciones: { categorias?: Categoria[]; fecha?: string } = {}
): Promise<AnimalPeso[]> {
  const cats = opciones.categorias?.length ? opciones.categorias : null;
  const animales = await db.getAllAsync<Omit<AnimalPeso, 'resumen' | 'pesoEnFecha' | 'tipoEnFecha'>>(
    `SELECT id, arete, nombre, sexo, categoria, fecha_nacimiento FROM animales
     WHERE deleted_at IS NULL AND estado = 'activo'
       ${cats ? `AND categoria IN (${cats.map(() => '?').join(', ')})` : ''}
     ORDER BY CAST(arete AS INTEGER) = 0, CAST(arete AS INTEGER), arete`,
    cats ?? []
  );
  const pesajes = await db.getAllAsync<Pesaje>(
    `SELECT p.* FROM pesajes p JOIN animales a ON a.id = p.animal_id
     WHERE p.deleted_at IS NULL AND a.deleted_at IS NULL AND a.estado = 'activo'`
  );
  const porAnimal = new Map<string, Pesaje[]>();
  for (const p of pesajes) porAnimal.set(p.animal_id, [...(porAnimal.get(p.animal_id) ?? []), p]);

  return animales.map((a) => {
    const lista = porAnimal.get(a.id) ?? [];
    const enFecha = opciones.fecha ? lista.find((p) => p.fecha === opciones.fecha) : undefined;
    // Para calcular la ganancia "antes de este pesaje", excluir lo registrado en esa misma fecha.
    const historial = enFecha ? lista.filter((p) => p.id !== enFecha.id) : lista;
    return {
      ...a,
      resumen: resumirPesajes(historial),
      pesoEnFecha: enFecha?.peso_kg ?? null,
      tipoEnFecha: enFecha?.tipo ?? null,
    };
  });
}

export type ResumenPesajes = {
  /** Animales con pesaje en los últimos 30 días. */
  pesados30: number;
  /** GDP promedio (último periodo) de los animales pesados en los últimos 30 días. */
  gdpPromedio: number | null;
};

export function resumenPesajes(lista: AnimalPeso[]): ResumenPesajes {
  const desde = addDays(today(), -30);
  const recientes = lista.filter((a) => a.resumen.ultimo && a.resumen.ultimo.fecha >= desde);
  const gdps = recientes.map((a) => a.resumen.gdpUltimo).filter((g): g is number => g !== null);
  return {
    pesados30: recientes.length,
    gdpPromedio: gdps.length ? Math.round(gdps.reduce((s, g) => s + g, 0) / gdps.length) : null,
  };
}
