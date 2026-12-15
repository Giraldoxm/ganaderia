import { addDays, diasHasta, today } from '@/lib/domain';

/** Gestación bovina promedio (días). */
export const GESTACION_DIAS = 283;
/** Secar la vaca ~60 días antes del parto. */
export const SECADO_ANTES_DIAS = 60;
/** Confirmar preñez por palpación desde ~45 días después del servicio. */
export const PALPAR_DESDE_DIAS = 45;
/** Ventana en que se espera repetición de celo si no quedó preñada. */
export const CELO_REPETICION = { desde: 18, hasta: 24 };
/** Alertar partos dentro de estos días. */
export const PARTO_ALERTA_DIAS = 30;

export type TipoRepro = 'celo' | 'servicio' | 'palpacion' | 'parto' | 'aborto' | 'secado';

export const TIPOS_REPRO: {
  value: TipoRepro;
  label: string;
  icon: 'flame' | 'heart' | 'hand-left' | 'happy' | 'heart-dislike' | 'pause-circle';
}[] = [
  { value: 'celo', label: 'Celo', icon: 'flame' },
  { value: 'servicio', label: 'Servicio', icon: 'heart' },
  { value: 'palpacion', label: 'Palpación', icon: 'hand-left' },
  { value: 'parto', label: 'Parto', icon: 'happy' },
  { value: 'aborto', label: 'Aborto', icon: 'heart-dislike' },
  { value: 'secado', label: 'Secado', icon: 'pause-circle' },
];

export function tipoRepro(t: string) {
  return TIPOS_REPRO.find((x) => x.value === t) ?? TIPOS_REPRO[0];
}

export type EventoRepro = {
  id: string;
  animal_id: string;
  fecha: string;
  tipo: TipoRepro;
  metodo: 'monta' | 'ia' | null;
  toro: string | null;
  resultado: string | null;
  dias_gestacion: number | null;
  cria_id: string | null;
  notas: string | null;
  created_at: string;
};

export type EstadoRepro = {
  estado: 'prenada' | 'servida' | 'vacia' | 'sin_datos';
  /** true = en ordeño, false = seca, null = nunca ha parido */
  enOrdeno: boolean | null;
  partos: number;
  ultimoParto: string | null;
  ultimoServicio: EventoRepro | null;
  /** Fecha estimada de concepción (si está servida o preñada). */
  concepcion: string | null;
  /** Fecha probable de parto. */
  fpp: string | null;
  fechaSecado: string | null;
  /** Días desde el último parto (si no está preñada). */
  diasPosparto: number | null;
  /** Días abiertos del ciclo actual: parto → concepción (si está preñada). */
  diasAbiertos: number | null;
  /** Días desde el último servicio (si está servida). */
  diasDesdeServicio: number | null;
};

export const ESTADO_LABEL: Record<EstadoRepro['estado'], string> = {
  prenada: 'Preñada',
  servida: 'Servida',
  vacia: 'Vacía',
  sin_datos: 'Sin registros',
};

const diasEntre = (a: string, b: string) => -diasHasta(a) + diasHasta(b);

/** Calcula el estado reproductivo a partir del historial (en cualquier orden). */
export function calcularEstado(eventos: EventoRepro[]): EstadoRepro {
  const ordenados = [...eventos].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || a.created_at.localeCompare(b.created_at)
  );

  let estado: EstadoRepro['estado'] = 'sin_datos';
  let enOrdeno: boolean | null = null;
  let partos = 0;
  let ultimoParto: string | null = null;
  let ultimoServicio: EventoRepro | null = null;
  let concepcion: string | null = null;

  for (const e of ordenados) {
    switch (e.tipo) {
      case 'celo':
        if (estado === 'sin_datos') estado = 'vacia';
        break;
      case 'servicio':
        estado = 'servida';
        ultimoServicio = e;
        concepcion = e.fecha;
        break;
      case 'palpacion':
        if (e.resultado === 'prenada') {
          estado = 'prenada';
          if (e.dias_gestacion) concepcion = addDays(e.fecha, -e.dias_gestacion);
          else concepcion = ultimoServicio?.fecha ?? null;
        } else {
          estado = 'vacia';
          concepcion = null;
        }
        break;
      case 'parto':
        partos++;
        ultimoParto = e.fecha;
        enOrdeno = true;
        estado = 'vacia';
        ultimoServicio = null;
        concepcion = null;
        break;
      case 'aborto':
        estado = 'vacia';
        ultimoServicio = null;
        concepcion = null;
        break;
      case 'secado':
        enOrdeno = false;
        break;
    }
  }

  const gestante = estado === 'prenada' || estado === 'servida';
  const fpp = gestante && concepcion ? addDays(concepcion, GESTACION_DIAS) : null;
  const hoy = today();

  return {
    estado,
    enOrdeno,
    partos,
    ultimoParto,
    ultimoServicio,
    concepcion: gestante ? concepcion : null,
    fpp,
    fechaSecado: fpp ? addDays(fpp, -SECADO_ANTES_DIAS) : null,
    diasPosparto: !gestante && ultimoParto ? diasEntre(ultimoParto, hoy) : null,
    diasAbiertos:
      estado === 'prenada' && ultimoParto && concepcion ? diasEntre(ultimoParto, concepcion) : null,
    diasDesdeServicio: estado === 'servida' && ultimoServicio ? diasEntre(ultimoServicio.fecha, hoy) : null,
  };
}

/** Intervalos entre partos consecutivos (días). */
export function intervalosEntrePartos(eventos: EventoRepro[]): number[] {
  const partos = eventos
    .filter((e) => e.tipo === 'parto')
    .map((e) => e.fecha)
    .sort();
  const out: number[] = [];
  for (let i = 1; i < partos.length; i++) out.push(diasEntre(partos[i - 1], partos[i]));
  return out;
}

export type AlertaRepro = {
  tipo: 'parto' | 'secar' | 'palpar' | 'celo';
  fecha: string; // fecha relevante (parto probable, secado, etc.)
  texto: string;
};

/** Alertas reproductivas de una hembra según su estado. */
export function alertasDe(e: EstadoRepro): AlertaRepro[] {
  const out: AlertaRepro[] = [];
  if (e.estado === 'prenada' && e.fpp) {
    const d = diasHasta(e.fpp);
    if (d <= PARTO_ALERTA_DIAS) {
      out.push({ tipo: 'parto', fecha: e.fpp, texto: d < 0 ? 'Parto atrasado' : 'Parto próximo' });
    }
    if (e.enOrdeno && e.fechaSecado && diasHasta(e.fechaSecado) <= 0 && d > 0) {
      out.push({ tipo: 'secar', fecha: e.fechaSecado, texto: 'Secar' });
    }
  }
  if (e.estado === 'servida' && e.diasDesdeServicio !== null && e.ultimoServicio) {
    if (e.diasDesdeServicio >= PALPAR_DESDE_DIAS) {
      out.push({
        tipo: 'palpar',
        fecha: addDays(e.ultimoServicio.fecha, PALPAR_DESDE_DIAS),
        texto: 'Confirmar preñez',
      });
    } else if (
      e.diasDesdeServicio >= CELO_REPETICION.desde &&
      e.diasDesdeServicio <= CELO_REPETICION.hasta
    ) {
      out.push({
        tipo: 'celo',
        fecha: addDays(e.ultimoServicio.fecha, 21),
        texto: 'Vigilar repetición de celo',
      });
    }
  }
  return out;
}
