import type { SQLiteDatabase } from 'expo-sqlite';

import { preciosLeche, resumenMes } from '@/db/finanzas';
import { animalesConPeso, resumenPesajes } from '@/db/pesajes';
import { estadoHato, indicadoresRepro, VACA_SECA_SQL } from '@/db/reproduccion';
import { getConfig, setConfig } from '@/db/respaldo';
import { addDays, parseISODate, today } from '@/lib/domain';
import { mesActual, precioEn } from '@/lib/finanzas';
import { calcularEstado, type EventoRepro } from '@/lib/reproduccion';
import { METAS_DEFECTO, type DatosVaca, type Metas } from '@/lib/tablero';

const CONFIG_METAS = 'metas';

export async function leerMetas(db: SQLiteDatabase): Promise<Metas> {
  const v = await getConfig(db, CONFIG_METAS);
  if (!v) return METAS_DEFECTO;
  try {
    return { ...METAS_DEFECTO, ...JSON.parse(v) };
  } catch {
    return METAS_DEFECTO;
  }
}

export async function guardarMetas(db: SQLiteDatabase, m: Metas) {
  await setConfig(db, CONFIG_METAS, JSON.stringify(m));
}

/** Datos por vaca (activas) para decidir descartes y mejores. */
export async function datosVacas(db: SQLiteDatabase): Promise<{ vacas: DatosVaca[]; promedioHato: number | null }> {
  const hoy = today();
  const vacas = await db.getAllAsync<{ id: string; arete: string; nombre: string | null; fecha_nacimiento: string | null }>(
    `SELECT id, arete, nombre, fecha_nacimiento FROM animales
     WHERE deleted_at IS NULL AND estado = 'activo' AND sexo = 'H' AND categoria = 'vaca'
     ORDER BY CAST(arete AS INTEGER) = 0, CAST(arete AS INTEGER), arete`
  );
  const leche = await db.getAllAsync<{ animal_id: string; litros: number; dias: number }>(
    `SELECT animal_id, SUM(litros) AS litros, COUNT(DISTINCT fecha) AS dias FROM ordenos
     WHERE deleted_at IS NULL AND animal_id IS NOT NULL AND fecha >= ?
     GROUP BY animal_id`,
    addDays(hoy, -29)
  );
  const eventos = await db.getAllAsync<EventoRepro>('SELECT * FROM reproduccion_eventos WHERE deleted_at IS NULL');
  const tratamientos = await db.getAllAsync<{ animal_id: string; n: number }>(
    `SELECT sa.animal_id, COUNT(*) AS n FROM sanidad_animales sa
     JOIN sanidad_eventos e ON e.id = sa.evento_id
     WHERE sa.deleted_at IS NULL AND e.deleted_at IS NULL AND e.tipo = 'tratamiento' AND e.fecha >= ?
     GROUP BY sa.animal_id`,
    addDays(hoy, -365)
  );

  const lecheDe = new Map(leche.map((l) => [l.animal_id, l]));
  const tratDe = new Map(tratamientos.map((t) => [t.animal_id, t.n]));
  const eventosDe = new Map<string, EventoRepro[]>();
  for (const e of eventos) eventosDe.set(e.animal_id, [...(eventosDe.get(e.animal_id) ?? []), e]);

  const datos: DatosVaca[] = vacas.map((v) => {
    const evs = (eventosDe.get(v.id) ?? []).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.created_at.localeCompare(b.created_at));
    const estado = calcularEstado(evs);
    // Servicios desde el último parto/aborto (si no está preñada).
    const corte = [...evs].reverse().find((e) => e.tipo === 'parto' || e.tipo === 'aborto')?.fecha ?? '';
    const servicios = estado.estado === 'prenada' ? 0 : evs.filter((e) => e.tipo === 'servicio' && e.fecha > corte).length;
    const l = lecheDe.get(v.id);
    let edad: number | null = null;
    if (v.fecha_nacimiento) {
      edad = Math.floor((parseISODate(hoy).getTime() - parseISODate(v.fecha_nacimiento).getTime()) / (365.25 * 86_400_000));
    }
    return {
      id: v.id,
      arete: v.arete,
      nombre: v.nombre,
      promedioLitros: l ? l.litros / l.dias : null,
      diasConLeche: l?.dias ?? 0,
      estado,
      serviciosSinPrenez: servicios,
      abortos: evs.filter((e) => e.tipo === 'aborto').length,
      tratamientosAnio: tratDe.get(v.id) ?? 0,
      edadAnios: edad,
    };
  });

  const conLeche = datos.filter((d) => d.promedioLitros !== null && d.diasConLeche >= 5);
  const promedioHato = conLeche.length ? conLeche.reduce((s, d) => s + (d.promedioLitros ?? 0), 0) / conLeche.length : null;
  return { vacas: datos, promedioHato };
}

export type Indicadores = {
  litrosVaca: number | null;
  vacasEnOrdeno: number;
  iep: number | null;
  diasAbiertos: number | null;
  gdp: number | null;
  /** Precio vigente − costo por litro del mes en curso. */
  margenLitro: number | null;
};

export async function indicadores(db: SQLiteDatabase): Promise<Indicadores> {
  const hoy = today();
  const leche = await db.getFirstAsync<{ litros: number | null; dias: number }>(
    `SELECT SUM(litros) AS litros, COUNT(DISTINCT fecha) AS dias FROM ordenos
     WHERE deleted_at IS NULL AND fecha >= ?`,
    addDays(hoy, -29)
  );
  const ordeno = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM animales a
     WHERE a.deleted_at IS NULL AND a.estado = 'activo' AND a.categoria = 'vaca' AND NOT ${VACA_SECA_SQL}`
  );
  const vacasEnOrdeno = ordeno?.n ?? 0;
  const litrosVaca =
    leche?.litros && leche.dias && vacasEnOrdeno ? Math.round((leche.litros / leche.dias / vacasEnOrdeno) * 10) / 10 : null;

  const hato = await estadoHato(db);
  const repro = await indicadoresRepro(db, hato);
  const gdp = resumenPesajes(await animalesConPeso(db)).gdpPromedio;

  const precio = precioEn(await preciosLeche(db), hoy);
  const mes = await resumenMes(db, mesActual());
  const margenLitro = precio !== null && mes.costoPorLitro !== null ? precio - mes.costoPorLitro : null;

  return { litrosVaca, vacasEnOrdeno, iep: repro.intervaloPartos, diasAbiertos: repro.diasAbiertos, gdp, margenLitro };
}

export type Periodo = { lecheDiaria: number; partos: number; gastos: number; ventas: number };

/** Últimos 30 días contra los 30 anteriores (ventanas iguales, comparación justa). */
export async function comparativo(db: SQLiteDatabase): Promise<{ actual: Periodo; anterior: Periodo }> {
  const hoy = today();
  const periodo = async (desde: string, hasta: string): Promise<Periodo> => {
    const l = await db.getFirstAsync<{ litros: number | null; dias: number }>(
      'SELECT SUM(litros) AS litros, COUNT(DISTINCT fecha) AS dias FROM ordenos WHERE deleted_at IS NULL AND fecha BETWEEN ? AND ?',
      desde,
      hasta
    );
    const p = await db.getFirstAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM reproduccion_eventos WHERE deleted_at IS NULL AND tipo = 'parto' AND fecha BETWEEN ? AND ?",
      desde,
      hasta
    );
    const g = await db.getFirstAsync<{ t: number | null }>(
      "SELECT SUM(monto) AS t FROM finanzas WHERE deleted_at IS NULL AND tipo = 'gasto' AND fecha BETWEEN ? AND ?",
      desde,
      hasta
    );
    const v = await db.getFirstAsync<{ t: number | null }>(
      "SELECT SUM(precio) AS t FROM movimientos WHERE deleted_at IS NULL AND tipo = 'venta' AND fecha BETWEEN ? AND ?",
      desde,
      hasta
    );
    return {
      lecheDiaria: l?.litros && l.dias ? Math.round((l.litros / l.dias) * 10) / 10 : 0,
      partos: p?.n ?? 0,
      gastos: g?.t ?? 0,
      ventas: v?.t ?? 0,
    };
  };
  return {
    actual: await periodo(addDays(hoy, -29), hoy),
    anterior: await periodo(addDays(hoy, -59), addDays(hoy, -30)),
  };
}
