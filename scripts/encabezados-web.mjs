// Después de `expo export --platform web`: agrega los encabezados que necesita la base de datos
// del navegador (SharedArrayBuffer) para que EAS Hosting los envíe en cada respuesta.
import fs from 'node:fs';
import path from 'node:path';

const archivo = path.join('dist', '_expo', '.routes.json');
const actual = fs.existsSync(archivo) ? JSON.parse(fs.readFileSync(archivo, 'utf8')) : {};
actual.headers = {
  ...actual.headers,
  'Cross-Origin-Embedder-Policy': 'credentialless',
  'Cross-Origin-Opener-Policy': 'same-origin',
};
fs.mkdirSync(path.dirname(archivo), { recursive: true });
fs.writeFileSync(archivo, JSON.stringify(actual, null, 2));
console.log('Encabezados web listos en', archivo);
