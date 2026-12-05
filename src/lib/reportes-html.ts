/**
 * Plantillas HTML de los reportes en PDF (se convierten con expo-print).
 * Funciones puras: reciben datos y devuelven HTML. TODO texto del usuario pasa por `esc`.
 */

export function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const CSS = `
  @page { margin: 28px 32px; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Roboto, 'Segoe UI', Arial, sans-serif; color: #0F172A; font-size: 11px; line-height: 1.45; margin: 0; }
  header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #0F766E; padding-bottom: 10px; margin-bottom: 16px; }
  header .marca { color: #0F766E; font-weight: 800; font-size: 12px; letter-spacing: .5px; text-transform: uppercase; }
  h1 { font-size: 22px; margin: 2px 0 0; }
  header .sub { color: #5B6B7A; font-size: 11px; margin-top: 2px; }
  header .fecha { text-align: right; color: #5B6B7A; font-size: 10px; }
  h2 { font-size: 13px; color: #0F766E; text-transform: uppercase; letter-spacing: .4px; margin: 18px 0 8px; border-bottom: 1px solid #E3EAE8; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
  th { background: #EEF3F2; text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .3px; color: #334155; padding: 6px 8px; }
  td { padding: 5px 8px; border-bottom: 1px solid #EEF2F1; vertical-align: top; }
  tr { page-break-inside: avoid; }
  .num { text-align: right; white-space: nowrap; }
  .kpis { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 4px; }
  .kpi { flex: 1 1 22%; background: #F2F6F5; border-radius: 8px; padding: 8px 10px; min-width: 110px; }
  .kpi .v { font-size: 17px; font-weight: 800; }
  .kpi .l { font-size: 9.5px; color: #5B6B7A; text-transform: uppercase; letter-spacing: .3px; }
  .ficha { display: flex; gap: 16px; align-items: flex-start; }
  .ficha img { width: 190px; height: 150px; object-fit: cover; border-radius: 10px; }
  .datos { flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; }
  .datos div span { color: #5B6B7A; display: block; font-size: 9.5px; text-transform: uppercase; }
  .vacio { color: #5B6B7A; font-style: italic; }
  .tag { display: inline-block; background: #CCFBF1; color: #0F766E; border-radius: 10px; padding: 1px 8px; font-size: 10px; font-weight: 700; }
  footer { margin-top: 24px; color: #94A3B8; font-size: 9px; text-align: center; }
`;

function documento(o: { titulo: string; subtitulo?: string; finca: string | null; generado: string; cuerpo: string }) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <header>
    <div>
      <div class="marca">${esc(o.finca || 'Ganadería')}</div>
      <h1>${esc(o.titulo)}</h1>
      ${o.subtitulo ? `<div class="sub">${esc(o.subtitulo)}</div>` : ''}
    </div>
    <div class="fecha">Generado el<br><strong>${esc(o.generado)}</strong></div>
  </header>
  ${o.cuerpo}
  <footer>Generado con la app Ganadería · los datos provienen de los registros de la finca</footer>
  </body></html>`;
}

function tabla(cols: { t: string; num?: boolean }[], filas: (string | number | null)[][], vacio = 'Sin registros') {
  if (filas.length === 0) return `<p class="vacio">${esc(vacio)}</p>`;
  return `<table><thead><tr>${cols.map((c) => `<th${c.num ? ' class="num"' : ''}>${esc(c.t)}</th>`).join('')}</tr></thead><tbody>${filas
    .map((f) => `<tr>${f.map((v, i) => `<td${cols[i]?.num ? ' class="num"' : ''}>${esc(v ?? '—')}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;
}

const kpis = (items: { l: string; v: string }[]) =>
  `<div class="kpis">${items.map((k) => `<div class="kpi"><div class="v">${esc(k.v)}</div><div class="l">${esc(k.l)}</div></div>`).join('')}</div>`;

/* ---------- Hoja de vida ---------- */

export type DatosHojaDeVida = {
  finca: string | null;
  generado: string;
  fotoDataUri: string | null;
  animal: {
    arete: string;
    nombre: string | null;
    sexo: string;
    categoria: string;
    raza: string | null;
    nacimiento: string;
    edad: string | null;
    origen: string;
    estado: string;
    potrero: string | null;
    madre: string | null;
    padre: string | null;
    notas: string | null;
  };
  repro: { resumen: string | null; eventos: { fecha: string; evento: string; detalle: string }[] };
  crias: { arete: string; nombre: string | null; nacimiento: string; sexo: string }[];
  sanidad: { fecha: string; tipo: string; producto: string; dosis: string | null }[];
  pesajes: { fecha: string; peso: string; tipo: string; gdp: string | null }[];
  leche: { ultimos30: string | null; promedio: string | null };
  movimientos: { fecha: string; tipo: string; detalle: string }[];
};

export function htmlHojaDeVida(d: DatosHojaDeVida) {
  const a = d.animal;
  const dato = (l: string, v: string | null) => `<div><span>${esc(l)}</span>${esc(v || '—')}</div>`;
  const cuerpo = `
  <div class="ficha">
    ${d.fotoDataUri ? `<img src="${d.fotoDataUri}" alt="">` : ''}
    <div class="datos">
      ${dato('Arete', a.arete)}${dato('Nombre', a.nombre)}${dato('Sexo', a.sexo)}${dato('Categoría', a.categoria)}
      ${dato('Raza', a.raza)}${dato('Nacimiento', a.nacimiento)}${dato('Edad', a.edad)}${dato('Origen', a.origen)}
      ${dato('Madre', a.madre)}${dato('Padre', a.padre)}${dato('Potrero', a.potrero)}${dato('Estado', a.estado)}
    </div>
  </div>
  ${a.notas ? `<p><strong>Notas:</strong> ${esc(a.notas)}</p>` : ''}
  ${
    d.leche.ultimos30 || d.repro.resumen
      ? `<h2>Resumen</h2>${kpis([
          ...(d.leche.ultimos30 ? [{ l: 'Leche últimos 30 días', v: d.leche.ultimos30 }] : []),
          ...(d.leche.promedio ? [{ l: 'Promedio por día', v: d.leche.promedio }] : []),
          ...(d.repro.resumen ? [{ l: 'Estado reproductivo', v: d.repro.resumen }] : []),
        ])}`
      : ''
  }
  ${d.repro.eventos.length ? `<h2>Reproducción</h2>${tabla([{ t: 'Fecha' }, { t: 'Evento' }, { t: 'Detalle' }], d.repro.eventos.map((e) => [e.fecha, e.evento, e.detalle]))}` : ''}
  ${d.crias.length ? `<h2>Crías (${d.crias.length})</h2>${tabla([{ t: 'Arete' }, { t: 'Nombre' }, { t: 'Sexo' }, { t: 'Nacimiento' }], d.crias.map((c) => [c.arete, c.nombre, c.sexo, c.nacimiento]))}` : ''}
  <h2>Sanidad</h2>${tabla([{ t: 'Fecha' }, { t: 'Tipo' }, { t: 'Producto' }, { t: 'Dosis' }], d.sanidad.map((s) => [s.fecha, s.tipo, s.producto, s.dosis]), 'Sin vacunas ni tratamientos registrados')}
  ${d.pesajes.length ? `<h2>Pesajes</h2>${tabla([{ t: 'Fecha' }, { t: 'Tipo' }, { t: 'Peso', num: true }, { t: 'Ganancia', num: true }], d.pesajes.map((p) => [p.fecha, p.tipo, p.peso, p.gdp]))}` : ''}
  ${d.movimientos.length ? `<h2>Movimientos</h2>${tabla([{ t: 'Fecha' }, { t: 'Tipo' }, { t: 'Detalle' }], d.movimientos.map((m) => [m.fecha, m.tipo, m.detalle]))}` : ''}
  `;
  return documento({
    titulo: `Hoja de vida · ${a.arete}${a.nombre ? ` (${a.nombre})` : ''}`,
    subtitulo: `${a.categoria} · ${a.raza ?? 'raza sin registrar'}`,
    finca: d.finca,
    generado: d.generado,
    cuerpo,
  });
}

/* ---------- Inventario ---------- */

export type DatosInventario = {
  finca: string | null;
  generado: string;
  porCategoria: { categoria: string; n: number }[];
  total: number;
  animales: {
    arete: string;
    nombre: string | null;
    sexo: string;
    categoria: string;
    raza: string | null;
    edad: string | null;
    potrero: string | null;
    repro: string | null;
    peso: string | null;
  }[];
};

export function htmlInventario(d: DatosInventario) {
  const cuerpo = `
  ${kpis([{ l: 'Animales activos', v: String(d.total) }, ...d.porCategoria.map((c) => ({ l: c.categoria, v: String(c.n) }))])}
  <h2>Animales</h2>
  ${tabla(
    [{ t: 'Arete' }, { t: 'Nombre' }, { t: 'Sexo' }, { t: 'Categoría' }, { t: 'Raza' }, { t: 'Edad' }, { t: 'Potrero' }, { t: 'Reproducción' }, { t: 'Último peso', num: true }],
    d.animales.map((a) => [a.arete, a.nombre, a.sexo, a.categoria, a.raza, a.edad, a.potrero, a.repro, a.peso]),
    'No hay animales activos'
  )}`;
  return documento({ titulo: 'Inventario del hato', subtitulo: `${d.total} animales activos`, finca: d.finca, generado: d.generado, cuerpo });
}

/* ---------- Registro sanitario ---------- */

export type DatosSanitario = {
  finca: string | null;
  generado: string;
  periodo: string;
  eventos: { fecha: string; tipo: string; producto: string; dosis: string | null; animales: string; cantidad: number; retiro: string | null }[];
};

export function htmlSanitario(d: DatosSanitario) {
  const vacunas = d.eventos.filter((e) => e.tipo === 'Vacuna');
  const cuerpo = `
  ${kpis([
    { l: 'Aplicaciones', v: String(d.eventos.length) },
    { l: 'Vacunaciones', v: String(vacunas.length) },
    { l: 'Animales vacunados', v: String(vacunas.reduce((s, e) => s + e.cantidad, 0)) },
  ])}
  <h2>Detalle</h2>
  ${tabla(
    [{ t: 'Fecha' }, { t: 'Tipo' }, { t: 'Producto' }, { t: 'Dosis' }, { t: 'Retiro' }, { t: 'Cant.', num: true }, { t: 'Animales (aretes)' }],
    d.eventos.map((e) => [e.fecha, e.tipo, e.producto, e.dosis, e.retiro, e.cantidad, e.animales]),
    'Sin aplicaciones en el período'
  )}`;
  return documento({ titulo: 'Registro sanitario', subtitulo: d.periodo, finca: d.finca, generado: d.generado, cuerpo });
}

/* ---------- Informe mensual ---------- */

export type DatosInforme = {
  finca: string | null;
  generado: string;
  mes: string;
  hato: { total: number; porCategoria: { categoria: string; n: number }[] };
  leche: { total: string; diario: string; dias: number; porVaca: { arete: string; nombre: string | null; litros: string; promedio: string }[] };
  repro: { partos: number; servicios: number; palpaciones: number; prenadas: number; crias: { arete: string; madre: string; fecha: string }[] };
  sanidad: { fecha: string; tipo: string; producto: string; cantidad: number }[];
  movimientos: { fecha: string; tipo: string; detalle: string; valor: string | null }[];
  finanzas: { ingresos: string; gastos: string; balance: string; costoLitro: string | null; gastosCat: { categoria: string; total: string }[] } | null;
};

export function htmlInforme(d: DatosInforme) {
  const cuerpo = `
  <h2>Hato</h2>
  ${kpis([{ l: 'Animales activos', v: String(d.hato.total) }, ...d.hato.porCategoria.map((c) => ({ l: c.categoria, v: String(c.n) }))])}
  <h2>Leche</h2>
  ${kpis([
    { l: 'Litros del mes', v: d.leche.total },
    { l: 'Promedio por día', v: d.leche.diario },
    { l: 'Días con registro', v: String(d.leche.dias) },
  ])}
  ${d.leche.porVaca.length ? tabla([{ t: 'Arete' }, { t: 'Nombre' }, { t: 'Litros', num: true }, { t: 'Promedio/día', num: true }], d.leche.porVaca.map((v) => [v.arete, v.nombre, v.litros, v.promedio])) : ''}
  <h2>Reproducción</h2>
  ${kpis([
    { l: 'Partos', v: String(d.repro.partos) },
    { l: 'Servicios', v: String(d.repro.servicios) },
    { l: 'Palpaciones', v: String(d.repro.palpaciones) },
    { l: 'Preñadas hoy', v: String(d.repro.prenadas) },
  ])}
  ${d.repro.crias.length ? tabla([{ t: 'Fecha' }, { t: 'Cría' }, { t: 'Madre' }], d.repro.crias.map((c) => [c.fecha, c.arete, c.madre])) : ''}
  <h2>Sanidad</h2>
  ${tabla([{ t: 'Fecha' }, { t: 'Tipo' }, { t: 'Producto' }, { t: 'Animales', num: true }], d.sanidad.map((s) => [s.fecha, s.tipo, s.producto, s.cantidad]), 'Sin aplicaciones en el mes')}
  <h2>Movimientos</h2>
  ${tabla([{ t: 'Fecha' }, { t: 'Tipo' }, { t: 'Detalle' }, { t: 'Valor', num: true }], d.movimientos.map((m) => [m.fecha, m.tipo, m.detalle, m.valor]), 'Sin ventas, compras, muertes ni traslados')}
  ${
    d.finanzas
      ? `<h2>Finanzas</h2>${kpis([
          { l: 'Ingresos', v: d.finanzas.ingresos },
          { l: 'Gastos', v: d.finanzas.gastos },
          { l: 'Balance', v: d.finanzas.balance },
          ...(d.finanzas.costoLitro ? [{ l: 'Costo por litro', v: d.finanzas.costoLitro }] : []),
        ])}${d.finanzas.gastosCat.length ? tabla([{ t: 'Categoría de gasto' }, { t: 'Total', num: true }], d.finanzas.gastosCat.map((g) => [g.categoria, g.total])) : ''}`
      : ''
  }`;
  return documento({ titulo: 'Informe mensual', subtitulo: d.mes, finca: d.finca, generado: d.generado, cuerpo });
}
