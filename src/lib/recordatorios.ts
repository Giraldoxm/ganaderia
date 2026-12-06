import { addDays, formatDate } from '@/lib/domain';
import type { EstadoPotrero } from '@/lib/potreros';
import { PALPAR_DESDE_DIAS, type EstadoRepro } from '@/lib/reproduccion';

/**
 * Agenda de recordatorios: qué hay que hacer cada día en los próximos días.
 * Se agrupa por fecha para mandar UNA notificación por día (no una por animal).
 */

type Hembra = { arete: string; nombre: string | null; estado: EstadoRepro };
type Dosis = { producto: string; proxima_fecha: string | null; animales: number; primer_arete: string | null };
type RetiroLeche = { arete: string; nombre: string | null; tipo: 'leche' | 'carne'; hasta: string };
type PotreroAgenda = { nombre: string; animales: number; estado: EstadoPotrero };
type InsumoAgenda = { nombre: string; lotes: { vencimiento: string | null }[] };

export type DiaAgenda = { fecha: string; tareas: string[] };

const quien = (a: { arete: string; nombre: string | null }) => `la ${a.arete}${a.nombre ? ` (${a.nombre})` : ''}`;

export function construirAgenda(
  datos: { hato: Hembra[]; dosis: Dosis[]; retiros: RetiroLeche[]; potreros?: PotreroAgenda[]; insumos?: InsumoAgenda[] },
  desde: string,
  dias: number
): DiaAgenda[] {
  const hasta = addDays(desde, dias);
  const porDia = new Map<string, string[]>();
  const agregar = (fecha: string | null | undefined, texto: string) => {
    if (!fecha || fecha < desde || fecha > hasta) return;
    porDia.set(fecha, [...(porDia.get(fecha) ?? []), texto]);
  };

  for (const h of datos.hato) {
    const e = h.estado;
    if (e.estado === 'prenada' && e.fpp) {
      agregar(addDays(e.fpp, -1), `Mañana es el parto probable de ${quien(h)}`);
      agregar(e.fpp, `Parto probable hoy: ${quien(h)}`);
      if (e.enOrdeno && e.fechaSecado) agregar(e.fechaSecado, `Secar a ${quien(h)} (parto probable ${formatDate(e.fpp)})`);
    }
    if (e.estado === 'servida' && e.ultimoServicio) {
      const s = e.ultimoServicio.fecha;
      agregar(addDays(s, 21), `Vigilar si ${quien(h)} repite celo (21 días del servicio)`);
      agregar(addDays(s, PALPAR_DESDE_DIAS), `Palpar a ${quien(h)}: ya lleva ${PALPAR_DESDE_DIAS} días servida`);
    }
  }

  for (const d of datos.dosis) {
    const para = d.animales === 1 && d.primer_arete ? `la ${d.primer_arete}` : `${d.animales} animales`;
    agregar(d.proxima_fecha, `Toca ${d.producto}: ${para}`);
  }

  for (const r of datos.retiros) {
    if (r.tipo === 'leche') agregar(r.hasta, `La leche de ${quien(r)} ya se puede vender`);
  }

  for (const p of datos.potreros ?? []) {
    const e = p.estado;
    if (e.estado === 'ocupado' && e.sacarEl) {
      agregar(e.sacarEl, `Sacar el ganado de ${p.nombre}: se cumple el tiempo de ocupación (${p.animales} ${p.animales === 1 ? 'animal' : 'animales'})`);
    } else if (e.estado === 'descanso' && e.listoEl) {
      agregar(e.listoEl, `El potrero ${p.nombre} ya descansó: está listo para pastorear`);
    }
  }

  for (const i of datos.insumos ?? []) {
    for (const v of new Set(i.lotes.map((l) => l.vencimiento).filter((x): x is string => !!x))) {
      agregar(addDays(v, -7), `En una semana se vence ${i.nombre} (${formatDate(v)})`);
      agregar(v, `Hoy se vence ${i.nombre}`);
    }
  }

  return [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([fecha, tareas]) => ({ fecha, tareas }));
}

/** Título y texto de la notificación de un día. */
export function textoNotificacion(dia: DiaAgenda, finca: string | null) {
  const n = dia.tareas.length;
  const titulo = n === 1 ? dia.tareas[0] : `${n} tareas hoy${finca ? ` en ${finca}` : ''}`;
  const cuerpo = n === 1 ? (finca ? `Recordatorio de ${finca}` : 'Recordatorio de la finca') : dia.tareas.map((t) => `• ${t}`).join('\n');
  return { titulo, cuerpo };
}
