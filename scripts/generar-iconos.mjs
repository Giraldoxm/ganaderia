// Genera el ícono de la app, el ícono adaptativo de Android y la imagen de la pantalla de carga.
// Uso: node scripts/generar-iconos.mjs
// Silueta de vaca: Material Design Icons (@mdi/js, licencia Apache 2.0).
import { mdiCow } from '@mdi/js';
import sharp from 'sharp';

const DESDE = '#14A098'; // degradado del fondo (paleta B)
const HASTA = '#0B4F4A';
const DIR = 'assets/images';

/** SVG con la vaca centrada ocupando `escala` del lado, sobre fondo opcional. */
function svg({ lado, escala, fondo, color = '#FFFFFF', radio = 0 }) {
  const t = lado * escala; // tamaño de la vaca
  const off = (lado - t) / 2;
  const s = t / 24; // el path de MDI está en una grilla de 24×24
  const defs = fondo
    ? `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
         <stop offset="0" stop-color="${DESDE}"/><stop offset="1" stop-color="${HASTA}"/>
       </linearGradient></defs>
       <rect width="${lado}" height="${lado}" rx="${radio}" fill="url(#g)"/>
       <circle cx="${lado / 2}" cy="${lado / 2}" r="${lado * 0.36}" fill="#FFFFFF" fill-opacity="0.08"/>`
    : '';
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}">
    ${defs}
    <path d="${mdiCow}" fill="${color}" transform="translate(${off} ${off + t * 0.03}) scale(${s})"/>
  </svg>`);
}

const fondoSolo = (lado) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${DESDE}"/><stop offset="1" stop-color="${HASTA}"/>
    </linearGradient></defs>
    <rect width="${lado}" height="${lado}" fill="url(#g)"/>
  </svg>`);

const tareas = [
  // Ícono general (Play Store / versiones viejas de Android): fondo completo, sin transparencia.
  ['icon.png', svg({ lado: 1024, escala: 0.56, fondo: true })],
  // Ícono adaptativo: la vaca debe caber en la zona segura central (66%).
  ['android-icon-foreground.png', svg({ lado: 512, escala: 0.46 })],
  ['android-icon-background.png', fondoSolo(512)],
  ['android-icon-monochrome.png', svg({ lado: 432, escala: 0.46 })],
  // Pantalla de carga: vaca blanca sobre el color de fondo del splash.
  ['splash-icon.png', svg({ lado: 512, escala: 0.9 })],
  // Ícono pequeño de las notificaciones de Android: silueta blanca sobre transparente.
  ['notification-icon.png', svg({ lado: 96, escala: 0.86 })],
  ['favicon.png', svg({ lado: 48, escala: 0.62, fondo: true, radio: 10 })],
];

for (const [nombre, data] of tareas) {
  await sharp(data).png().toFile(`${DIR}/${nombre}`);
  console.log('✔', nombre);
}
