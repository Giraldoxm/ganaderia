/**
 * "Para hoy": lo pendiente de la finca, en frases cortas y ordenado por urgencia.
 * Se muestra en Inicio; el detalle completo está en Alertas.
 */

export type NivelAviso = 'urgente' | 'atencion';

export type AvisoHoy = {
  clave: string;
  nivel: NivelAviso;
  icon: 'medkit' | 'water' | 'heart' | 'map' | 'cart' | 'time' | 'calendar';
  texto: string;
  /** Ruta que abre el aviso. */
  ruta: '/alertas' | '/potreros' | '/insumos' | '/reproduccion' | '/sanidad';
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

const lista = (nombres: string[], max = 2) =>
  nombres.length <= max ? nombres.join(' y ') : `${nombres.slice(0, max).join(', ')} y ${nombres.length - max} más`;

export function avisosDeHoy(d: {
  /** Alertas reproductivas de cada hembra. */
  repro: { tipo: 'parto' | 'secar' | 'palpar' | 'celo'; atrasado?: boolean }[];
  /** Dosis pendientes (vencidas o de los próximos días). */
  dosis: { vencida: boolean }[];
  /** Animales con leche en retiro. */
  retirosLeche: number;
  /** Potreros con más días de ocupación que la meta. */
  potrerosSacar: string[];
  /** Insumos por debajo del mínimo. */
  insumosBajos: string[];
  /** Insumos con lotes vencidos / por vencer. */
  insumosVencidos: string[];
  insumosPorVencer: string[];
}): AvisoHoy[] {
  const out: AvisoHoy[] = [];
  const n = (t: string) => d.repro.filter((r) => r.tipo === t).length;

  if (d.retirosLeche > 0) {
    out.push({
      clave: 'retiros',
      nivel: 'urgente',
      icon: 'water',
      texto: `${plural(d.retirosLeche, 'vaca', 'vacas')} en retiro: no vender su leche`,
      ruta: '/alertas',
    });
  }
  const atrasados = d.repro.filter((r) => r.tipo === 'parto' && r.atrasado).length;
  const partos = n('parto');
  if (partos > 0) {
    out.push({
      clave: 'partos',
      nivel: atrasados > 0 ? 'urgente' : 'atencion',
      icon: 'heart',
      texto:
        atrasados > 0
          ? `${plural(atrasados, 'parto atrasado', 'partos atrasados')}: revisar ${atrasados === 1 ? 'la vaca' : 'las vacas'}`
          : `${plural(partos, 'vaca para parir', 'vacas para parir')} este mes`,
      ruta: '/alertas',
    });
  }
  const vencidas = d.dosis.filter((x) => x.vencida).length;
  if (d.dosis.length > 0) {
    out.push({
      clave: 'dosis',
      nivel: vencidas > 0 ? 'urgente' : 'atencion',
      icon: 'medkit',
      texto:
        vencidas > 0
          ? `${plural(vencidas, 'vacuna o tratamiento atrasado', 'vacunas o tratamientos atrasados')}`
          : `${plural(d.dosis.length, 'vacuna o tratamiento', 'vacunas o tratamientos')} para esta semana`,
      ruta: '/alertas',
    });
  }
  const secar = n('secar');
  if (secar > 0) out.push({ clave: 'secar', nivel: 'atencion', icon: 'calendar', texto: `Secar ${plural(secar, 'vaca', 'vacas')}`, ruta: '/alertas' });
  const palpar = n('palpar');
  if (palpar > 0) {
    out.push({ clave: 'palpar', nivel: 'atencion', icon: 'calendar', texto: `Palpar ${plural(palpar, 'vaca', 'vacas')} para confirmar preñez`, ruta: '/alertas' });
  }
  const celo = n('celo');
  if (celo > 0) {
    out.push({ clave: 'celo', nivel: 'atencion', icon: 'heart', texto: `Vigilar celo en ${plural(celo, 'vaca', 'vacas')}`, ruta: '/alertas' });
  }
  if (d.potrerosSacar.length > 0) {
    out.push({ clave: 'potreros', nivel: 'atencion', icon: 'map', texto: `Sacar el ganado de ${lista(d.potrerosSacar)}`, ruta: '/potreros' });
  }
  if (d.insumosVencidos.length > 0) {
    out.push({ clave: 'vencidos', nivel: 'urgente', icon: 'time', texto: `Vencido: ${lista(d.insumosVencidos)}`, ruta: '/insumos' });
  }
  if (d.insumosBajos.length > 0) {
    out.push({ clave: 'comprar', nivel: 'atencion', icon: 'cart', texto: `Comprar ${lista(d.insumosBajos)}`, ruta: '/insumos' });
  }
  if (d.insumosPorVencer.length > 0) {
    out.push({ clave: 'porvencer', nivel: 'atencion', icon: 'time', texto: `Por vencer: ${lista(d.insumosPorVencer)}`, ruta: '/insumos' });
  }

  // Primero lo urgente, conservando el orden dentro de cada nivel.
  return [...out.filter((a) => a.nivel === 'urgente'), ...out.filter((a) => a.nivel === 'atencion')];
}
