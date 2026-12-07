import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { crearAnimal, type Animal } from '@/db/animales';
import { anularConsumos, consumirInsumo, type ConsumoInput } from '@/db/insumos';
import type { Sexo } from '@/lib/domain';
import {
  alertasDe,
  calcularEstado,
  intervalosEntrePartos,
  type AlertaRepro,
  type EstadoRepro,
  type EventoRepro,
  type TipoRepro,
} from '@/lib/reproduccion';
import { transaccion } from '@/db/transaccion';

const now = () => new Date().toISOString();
const clean = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

export type EventoReproInput = {
  animal_id: string;
  fecha: string;
  tipo: TipoRepro;
  metodo?: 'monta' | 'ia' | null;
  toro?: string | null;
  resultado?: string | null;
  dias_gestacion?: number | null;
  notas?: string | null;
};

export type CriaInput = { arete: string; nombre: string | null; sexo: Sexo; peso_kg?: number | null };

/**
 * Registra un evento reproductivo.
 * En un parto con cría viva, crea la cría (con madre, padre, fecha y potrero) en la misma transacción,
 * y si la madre era novilla pasa a vaca.
 */
export async function crearEventoRepro(
  db: SQLiteDatabase,
  input: EventoReproInput,
  cria?: CriaInput,
  /** Pajilla del inventario usada en una inseminación. */
  consumo?: ConsumoInput | null
) {
  const id = randomUUID();
  const ts = now();
  let criaId: string | null = null;

  await transaccion(db, async (txn) => {
    if (input.tipo === 'parto') {
      const madre = await txn.getFirstAsync<Animal>('SELECT * FROM animales WHERE id = ?', input.animal_id);
      if (cria && madre) {
        criaId = await crearAnimal(txn, {
          arete: cria.arete,
          nombre: cria.nombre,
          sexo: cria.sexo,
          categoria: cria.sexo === 'H' ? 'ternera' : 'ternero',
          raza: madre.raza,
          fecha_nacimiento: input.fecha,
          madre_id: madre.id,
          padre: clean(input.toro),
          potrero: madre.potrero,
          origen: 'nacido',
          estado: 'activo',
          notas: null,
        });
        if (cria.peso_kg) {
          await txn.runAsync(
            `INSERT INTO pesajes (id, animal_id, fecha, peso_kg, tipo, created_at, updated_at)
             VALUES (?, ?, ?, ?, 'nacimiento', ?, ?)`,
            randomUUID(),
            criaId,
            input.fecha,
            cria.peso_kg,
            ts,
            ts
          );
        }
      }
      if (madre?.categoria === 'novilla') {
        await txn.runAsync("UPDATE animales SET categoria = 'vaca', updated_at = ? WHERE id = ?", ts, madre.id);
      }
    }

    await txn.runAsync(
      `INSERT INTO reproduccion_eventos
        (id, animal_id, fecha, tipo, metodo, toro, resultado, dias_gestacion, cria_id, notas, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.animal_id,
      input.fecha,
      input.tipo,
      input.metodo ?? null,
      clean(input.toro),
      input.resultado ?? null,
      input.dias_gestacion ?? null,
      criaId,
      clean(input.notas),
      ts,
      ts
    );
    if (consumo) await consumirInsumo(txn, { ...consumo, fecha: input.fecha, origen: 'reproduccion', origen_id: id });
  });

  return { id, criaId };
}

/** Borrado lógico. La cría de un parto NO se borra (es un animal real). */
export async function eliminarEventoRepro(db: SQLiteDatabase, id: string) {
  const ts = now();
  await transaccion(db, async (txn) => {
    await txn.runAsync('UPDATE reproduccion_eventos SET deleted_at = ?, updated_at = ? WHERE id = ?', ts, ts, id);
    await anularConsumos(txn, 'reproduccion', id);
  });
}

export async function eventosDeAnimal(db: SQLiteDatabase, animalId: string) {
  return db.getAllAsync<EventoRepro & { cria_arete: string | null }>(
    `SELECT e.*, c.arete AS cria_arete
     FROM reproduccion_eventos e
     LEFT JOIN animales c ON c.id = e.cria_id
     WHERE e.animal_id = ? AND e.deleted_at IS NULL
     ORDER BY e.fecha DESC, e.created_at DESC`,
    animalId
  );
}

export async function estadoDeAnimal(db: SQLiteDatabase, animalId: string) {
  const eventos = await eventosDeAnimal(db, animalId);
  return { estado: calcularEstado(eventos), intervalos: intervalosEntrePartos(eventos) };
}

export type HembraRepro = {
  id: string;
  arete: string;
  nombre: string | null;
  categoria: string;
  potrero: string | null;
  estado: EstadoRepro;
  alertas: AlertaRepro[];
};

/** Estado reproductivo de todas las vacas y novillas activas. */
export async function estadoHato(db: SQLiteDatabase): Promise<HembraRepro[]> {
  const hembras = await db.getAllAsync<Pick<Animal, 'id' | 'arete' | 'nombre' | 'categoria' | 'potrero'>>(
    `SELECT id, arete, nombre, categoria, potrero FROM animales
     WHERE deleted_at IS NULL AND estado = 'activo' AND sexo = 'H' AND categoria IN ('vaca', 'novilla')
     ORDER BY CAST(arete AS INTEGER) = 0, CAST(arete AS INTEGER), arete`
  );
  const eventos = await db.getAllAsync<EventoRepro>(
    `SELECT e.* FROM reproduccion_eventos e
     JOIN animales a ON a.id = e.animal_id
     WHERE e.deleted_at IS NULL AND a.deleted_at IS NULL AND a.estado = 'activo'`
  );
  const porAnimal = new Map<string, EventoRepro[]>();
  for (const e of eventos) {
    const list = porAnimal.get(e.animal_id) ?? [];
    list.push(e);
    porAnimal.set(e.animal_id, list);
  }
  return hembras.map((h) => {
    const estado = calcularEstado(porAnimal.get(h.id) ?? []);
    return { ...h, estado, alertas: alertasDe(estado) };
  });
}

export type IndicadoresRepro = {
  /** Promedio de días abiertos (parto → concepción) de las preñadas. */
  diasAbiertos: number | null;
  /** Promedio de intervalo entre partos (todos los partos registrados). */
  intervaloPartos: number | null;
};

export async function indicadoresRepro(db: SQLiteDatabase, hato: HembraRepro[]): Promise<IndicadoresRepro> {
  const abiertos = hato.map((h) => h.estado.diasAbiertos).filter((d): d is number => d !== null);
  const partos = await db.getAllAsync<EventoRepro>(
    "SELECT * FROM reproduccion_eventos WHERE deleted_at IS NULL AND tipo = 'parto'"
  );
  const porAnimal = new Map<string, EventoRepro[]>();
  for (const p of partos) porAnimal.set(p.animal_id, [...(porAnimal.get(p.animal_id) ?? []), p]);
  const intervalos = [...porAnimal.values()].flatMap(intervalosEntrePartos);
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  return { diasAbiertos: avg(abiertos), intervaloPartos: avg(intervalos) };
}

/** Toros o pajillas usados antes, para sugerir. */
export async function torosUsados(db: SQLiteDatabase) {
  const rows = await db.getAllAsync<{ toro: string }>(
    `SELECT toro FROM reproduccion_eventos
     WHERE deleted_at IS NULL AND tipo = 'servicio' AND toro IS NOT NULL
     GROUP BY toro ORDER BY MAX(fecha) DESC LIMIT 8`
  );
  return rows.map((r) => r.toro);
}

/** Condición SQL (sobre el alias `a` de animales): la vaca está seca (secado sin parto posterior). */
export const VACA_SECA_SQL = `
  EXISTS (
    SELECT 1 FROM reproduccion_eventos s
    WHERE s.animal_id = a.id AND s.tipo = 'secado' AND s.deleted_at IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM reproduccion_eventos p
        WHERE p.animal_id = a.id AND p.tipo = 'parto' AND p.deleted_at IS NULL
          AND p.fecha > s.fecha
      )
  )`;
