import type { SQLiteDatabase } from 'expo-sqlite';

import { listarAnimales, listarHijos, obtenerAnimal, resumenHato } from '@/db/animales';
import { resumenMes } from '@/db/finanzas';
import { lechePorDia } from '@/db/leche';
import { movimientosDeAnimal } from '@/db/movimientos';
import { animalesConPeso, pesajesDeAnimal } from '@/db/pesajes';
import { estadoHato, eventosDeAnimal } from '@/db/reproduccion';
import { CONFIG_NOMBRE_FINCA, getConfig } from '@/db/respaldo';
import { historialAnimal } from '@/db/sanidad';
import { CATEGORIAS, categoriaLabel, formatAge, formatDate, formatLitros, tipoSanidad, today } from '@/lib/domain';
import { nombreMes, rangoMes, type Mes } from '@/lib/finanzas';
import { formatPesos, tipoMovimiento } from '@/lib/movimientos';
import { formatGdp, formatKg, gdp, tipoPesajeLabel } from '@/lib/pesajes';
import type { DatosHojaDeVida, DatosInforme, DatosInventario, DatosSanitario } from '@/lib/reportes-html';
import { ESTADO_LABEL, tipoRepro } from '@/lib/reproduccion';

const sexo = (s: string) => (s === 'H' ? 'Hembra' : 'Macho');
const conSigno = (n: number) => `${n < 0 ? '− ' : ''}${formatPesos(Math.abs(n))}`;

async function cabecera(db: SQLiteDatabase) {
  return { finca: await getConfig(db, CONFIG_NOMBRE_FINCA), generado: formatDate(today()) };
}

function porCategoria(p: Record<string, number>) {
  return CATEGORIAS.filter((c) => p[c.value]).map((c) => ({ categoria: c.plural, n: p[c.value] }));
}

/* ---------- Hoja de vida ---------- */

export async function datosHojaDeVida(db: SQLiteDatabase, animalId: string, fotoDataUri: string | null): Promise<DatosHojaDeVida | null> {
  const a = await obtenerAnimal(db, animalId);
  if (!a) return null;
  const [eventos, hijos, sanidad, pesajes, leche, movs] = await Promise.all([
    eventosDeAnimal(db, animalId),
    listarHijos(db, animalId),
    historialAnimal(db, animalId),
    pesajesDeAnimal(db, animalId),
    lechePorDia(db, 30, animalId),
    movimientosDeAnimal(db, animalId),
  ]);
  const estadoRepro = a.sexo === 'H' && (a.categoria === 'vaca' || a.categoria === 'novilla')
    ? (await estadoHato(db)).find((h) => h.id === animalId)?.estado
    : undefined;
  const conLeche = leche.filter((d) => d.litros > 0);
  const totalLeche = conLeche.reduce((s, d) => s + d.litros, 0);

  return {
    ...(await cabecera(db)),
    fotoDataUri,
    animal: {
      arete: a.arete,
      nombre: a.nombre,
      sexo: sexo(a.sexo),
      categoria: categoriaLabel(a.categoria),
      raza: a.raza,
      nacimiento: formatDate(a.fecha_nacimiento),
      edad: formatAge(a.fecha_nacimiento),
      origen: a.origen === 'nacido' ? 'Nacido en la finca' : 'Comprado',
      estado: a.estado === 'activo' ? 'Activo' : a.estado === 'vendido' ? 'Vendido' : 'Muerto',
      potrero: a.potrero,
      madre: a.madre_arete ? `${a.madre_arete}${a.madre_nombre ? ` (${a.madre_nombre})` : ''}` : null,
      padre: a.padre,
      notas: a.notas,
    },
    repro: {
      resumen: estadoRepro
        ? [ESTADO_LABEL[estadoRepro.estado], estadoRepro.fpp ? `parto ${formatDate(estadoRepro.fpp)}` : null, `${estadoRepro.partos} partos`]
            .filter(Boolean)
            .join(' · ')
        : null,
      eventos: eventos.map((e) => ({
        fecha: formatDate(e.fecha),
        evento: tipoRepro(e.tipo).label,
        detalle: [
          e.tipo === 'servicio' ? (e.metodo === 'ia' ? 'Inseminación' : 'Monta') : null,
          e.toro,
          e.tipo === 'palpacion' ? (e.resultado === 'prenada' ? 'Preñada' : 'Vacía') : null,
          e.tipo === 'parto' ? (e.resultado === 'muerto' ? 'Cría muerta' : `Cría ${e.cria_arete ?? 'viva'}`) : null,
          e.notas,
        ]
          .filter(Boolean)
          .join(' · '),
      })),
    },
    crias: hijos.map((h) => ({ arete: h.arete, nombre: h.nombre, nacimiento: formatDate(h.fecha_nacimiento), sexo: sexo(h.sexo) })),
    sanidad: sanidad.map((s) => ({ fecha: formatDate(s.fecha), tipo: tipoSanidad(s.tipo).label, producto: s.producto, dosis: s.dosis })),
    pesajes: [...pesajes].reverse().map((p, i, arr) => {
      const prev = arr[i + 1];
      const g = prev ? gdp(prev, p) : null;
      return { fecha: formatDate(p.fecha), peso: formatKg(p.peso_kg), tipo: tipoPesajeLabel(p.tipo), gdp: g !== null ? formatGdp(g) : null };
    }),
    leche: {
      ultimos30: totalLeche > 0 ? formatLitros(totalLeche) : null,
      promedio: conLeche.length ? formatLitros(totalLeche / conLeche.length) : null,
    },
    movimientos: movs.map((m) => ({
      fecha: formatDate(m.fecha),
      tipo: tipoMovimiento(m.tipo).label,
      detalle: [
        m.contraparte,
        m.peso_kg ? formatKg(m.peso_kg) : null,
        m.precio !== null ? formatPesos(m.precio) : null,
        m.causa,
        m.tipo === 'traslado' ? `${m.potrero_origen ?? 'sin potrero'} → ${m.potrero_destino}` : null,
      ]
        .filter(Boolean)
        .join(' · '),
    })),
  };
}

/* ---------- Inventario ---------- */

export async function datosInventario(db: SQLiteDatabase): Promise<DatosInventario> {
  const [animales, resumen, hato, pesos] = await Promise.all([
    listarAnimales(db, { estado: 'activo' }),
    resumenHato(db),
    estadoHato(db),
    animalesConPeso(db),
  ]);
  const repro = new Map(hato.map((h) => [h.id, h.estado]));
  const peso = new Map(pesos.map((p) => [p.id, p.resumen.ultimo]));
  return {
    ...(await cabecera(db)),
    total: resumen.total,
    porCategoria: porCategoria(resumen.porCategoria),
    animales: animales.map((a) => {
      const e = repro.get(a.id);
      const p = peso.get(a.id);
      return {
        arete: a.arete,
        nombre: a.nombre,
        sexo: sexo(a.sexo),
        categoria: categoriaLabel(a.categoria),
        raza: a.raza,
        edad: formatAge(a.fecha_nacimiento),
        potrero: a.potrero,
        repro: e ? `${ESTADO_LABEL[e.estado]}${e.enOrdeno === false ? ' · seca' : ''}` : null,
        peso: p ? `${formatKg(p.peso_kg)} (${formatDate(p.fecha)})` : null,
      };
    }),
  };
}

/* ---------- Registro sanitario ---------- */

export async function datosSanitario(db: SQLiteDatabase, desde: string, hasta: string): Promise<DatosSanitario> {
  const filas = await db.getAllAsync<{
    fecha: string;
    tipo: string;
    producto: string;
    dosis: string | null;
    retiro_leche_dias: number;
    retiro_carne_dias: number;
    aretes: string | null;
    n: number;
  }>(
    `SELECT e.fecha, e.tipo, e.producto, e.dosis, e.retiro_leche_dias, e.retiro_carne_dias,
            GROUP_CONCAT(a.arete, ', ') AS aretes, COUNT(a.id) AS n
     FROM sanidad_eventos e
     JOIN sanidad_animales sa ON sa.evento_id = e.id AND sa.deleted_at IS NULL
     JOIN animales a ON a.id = sa.animal_id
     WHERE e.deleted_at IS NULL AND e.fecha BETWEEN ? AND ?
     GROUP BY e.id
     ORDER BY e.fecha, e.created_at`,
    desde,
    hasta
  );
  return {
    ...(await cabecera(db)),
    periodo: `Del ${formatDate(desde)} al ${formatDate(hasta)}`,
    eventos: filas.map((f) => ({
      fecha: formatDate(f.fecha),
      tipo: tipoSanidad(f.tipo).label,
      producto: f.producto,
      dosis: f.dosis,
      animales: f.aretes ?? '',
      cantidad: f.n,
      retiro:
        [f.retiro_leche_dias ? `leche ${f.retiro_leche_dias} d` : null, f.retiro_carne_dias ? `carne ${f.retiro_carne_dias} d` : null]
          .filter(Boolean)
          .join(' · ') || null,
    })),
  };
}

/* ---------- Informe mensual ---------- */

export async function datosInforme(db: SQLiteDatabase, mes: Mes): Promise<DatosInforme> {
  const { desde, hasta } = rangoMes(mes);
  const [resumen, hato, fin] = await Promise.all([resumenHato(db), estadoHato(db), resumenMes(db, mes)]);

  const leche = await db.getFirstAsync<{ litros: number | null; dias: number }>(
    'SELECT SUM(litros) AS litros, COUNT(DISTINCT fecha) AS dias FROM ordenos WHERE deleted_at IS NULL AND fecha BETWEEN ? AND ?',
    desde,
    hasta
  );
  const porVaca = await db.getAllAsync<{ arete: string; nombre: string | null; litros: number; dias: number }>(
    `SELECT a.arete, a.nombre, SUM(o.litros) AS litros, COUNT(DISTINCT o.fecha) AS dias
     FROM ordenos o JOIN animales a ON a.id = o.animal_id
     WHERE o.deleted_at IS NULL AND o.fecha BETWEEN ? AND ?
     GROUP BY a.id ORDER BY litros DESC`,
    desde,
    hasta
  );
  const repro = await db.getAllAsync<{ tipo: string; n: number }>(
    'SELECT tipo, COUNT(*) AS n FROM reproduccion_eventos WHERE deleted_at IS NULL AND fecha BETWEEN ? AND ? GROUP BY tipo',
    desde,
    hasta
  );
  const crias = await db.getAllAsync<{ fecha: string; cria: string | null; madre: string }>(
    `SELECT e.fecha, c.arete AS cria, m.arete AS madre FROM reproduccion_eventos e
     JOIN animales m ON m.id = e.animal_id LEFT JOIN animales c ON c.id = e.cria_id
     WHERE e.deleted_at IS NULL AND e.tipo = 'parto' AND e.fecha BETWEEN ? AND ? ORDER BY e.fecha`,
    desde,
    hasta
  );
  const sanidad = await db.getAllAsync<{ fecha: string; tipo: string; producto: string; n: number }>(
    `SELECT e.fecha, e.tipo, e.producto, COUNT(sa.id) AS n FROM sanidad_eventos e
     JOIN sanidad_animales sa ON sa.evento_id = e.id AND sa.deleted_at IS NULL
     WHERE e.deleted_at IS NULL AND e.fecha BETWEEN ? AND ? GROUP BY e.id ORDER BY e.fecha`,
    desde,
    hasta
  );
  const movs = await db.getAllAsync<{ fecha: string; tipo: string; n: number; total: number | null; contraparte: string | null; causa: string | null; destino: string | null; arete: string }>(
    `SELECT MAX(m.fecha) AS fecha, m.tipo, COUNT(*) AS n, SUM(m.precio) AS total, MAX(m.contraparte) AS contraparte,
            MAX(m.causa) AS causa, MAX(m.potrero_destino) AS destino, MIN(a.arete) AS arete
     FROM movimientos m JOIN animales a ON a.id = m.animal_id
     WHERE m.deleted_at IS NULL AND m.fecha BETWEEN ? AND ? GROUP BY m.lote_id ORDER BY fecha`,
    desde,
    hasta
  );

  const n = (t: string) => repro.find((r) => r.tipo === t)?.n ?? 0;
  const litros = leche?.litros ?? 0;
  const hayFinanzas = fin.ingresos > 0 || fin.egresos > 0;

  return {
    ...(await cabecera(db)),
    mes: nombreMes(mes).replace(/^./, (c) => c.toUpperCase()),
    hato: { total: resumen.total, porCategoria: porCategoria(resumen.porCategoria) },
    leche: {
      total: formatLitros(litros),
      diario: leche?.dias ? formatLitros(litros / leche.dias) : '—',
      dias: leche?.dias ?? 0,
      porVaca: porVaca.map((v) => ({ arete: v.arete, nombre: v.nombre, litros: formatLitros(v.litros), promedio: formatLitros(v.litros / v.dias) })),
    },
    repro: {
      partos: n('parto'),
      servicios: n('servicio'),
      palpaciones: n('palpacion'),
      prenadas: hato.filter((h) => h.estado.estado === 'prenada').length,
      crias: crias.map((c) => ({ fecha: formatDate(c.fecha), arete: c.cria ?? 'Cría muerta', madre: c.madre })),
    },
    sanidad: sanidad.map((s) => ({ fecha: formatDate(s.fecha), tipo: tipoSanidad(s.tipo).label, producto: s.producto, cantidad: s.n })),
    movimientos: movs.map((m) => ({
      fecha: formatDate(m.fecha),
      tipo: tipoMovimiento(m.tipo).label,
      detalle: [m.n === 1 ? `Arete ${m.arete}` : `${m.n} animales`, m.contraparte, m.causa, m.destino ? `→ ${m.destino}` : null]
        .filter(Boolean)
        .join(' · '),
      valor: m.total ? formatPesos(m.total) : null,
    })),
    finanzas: hayFinanzas
      ? {
          ingresos: formatPesos(fin.ingresos),
          gastos: formatPesos(fin.egresos),
          balance: conSigno(fin.balance),
          costoLitro: fin.costoPorLitro !== null ? formatPesos(fin.costoPorLitro) : null,
          gastosCat: fin.gastosPorCategoria.map((g) => ({ categoria: g.categoria, total: formatPesos(g.total) })),
        }
      : null,
  };
}
