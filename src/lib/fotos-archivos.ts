import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import type { ImagePickerOptions } from 'expo-image-picker';

// La cámara y el editor de imágenes se cargan solo al usarlos (import dinámico):
// así, si alguno falla, no impide abrir el resto de la app.

/** Lado máximo de las fotos guardadas (px). Suficiente para identificar al animal y liviano (~150–300 KB). */
const LADO_MAX = 1280;

let carpeta: Directory | null = null;
function carpetaFotos() {
  if (!carpeta) {
    carpeta = new Directory(Paths.document, 'fotos');
    if (!carpeta.exists) carpeta.create({ intermediates: true });
  }
  return carpeta;
}

/** URI local de una foto a partir de su nombre de archivo. */
export function fotoUri(archivo: string) {
  return new File(carpetaFotos(), archivo).uri;
}

export function existeFoto(archivo: string) {
  return new File(carpetaFotos(), archivo).exists;
}

export class PermisoDenegadoError extends Error {}

/**
 * Abre la cámara o la galería, reduce y comprime la imagen, y la guarda en la carpeta de fotos.
 * Devuelve los nombres de archivo guardados ([] si se canceló).
 */
export async function tomarFotos(origen: 'camara' | 'galeria'): Promise<string[]> {
  const ImagePicker = await import('expo-image-picker');
  if (origen === 'camara') {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) throw new PermisoDenegadoError('Permite el uso de la cámara en los ajustes del celular.');
  }
  const opciones: ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 1, // la compresión se hace después, una sola vez
  };
  const res =
    origen === 'camara'
      ? await ImagePicker.launchCameraAsync(opciones)
      : await ImagePicker.launchImageLibraryAsync({
          ...opciones,
          allowsMultipleSelection: true,
          selectionLimit: 6,
          // Android: abre el selector de archivos del celular (con acceso a la Galería)
          // en lugar del selector de fotos de Google.
          legacy: true,
        });
  if (res.canceled) return [];

  const archivos: string[] = [];
  for (const asset of res.assets) archivos.push(await guardarComprimida(asset.uri, asset.width, asset.height));
  return archivos;
}

async function guardarComprimida(uri: string, ancho: number, alto: number) {
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  const ctx = ImageManipulator.manipulate(uri);
  if (Math.max(ancho, alto) > LADO_MAX) {
    ctx.resize(ancho >= alto ? { width: LADO_MAX } : { height: LADO_MAX });
  }
  const img = await ctx.renderAsync();
  const guardada = await img.saveAsync({ compress: 0.6, format: SaveFormat.JPEG });
  const nombre = `${randomUUID()}.jpg`;
  new File(guardada.uri).copySync(new File(carpetaFotos(), nombre));
  return nombre;
}

/** Lee fotos en base64 (para la copia de seguridad). Ignora las que no existan. */
export async function leerFotosBase64(archivos: string[]) {
  const out: Record<string, string> = {};
  for (const a of archivos) {
    const f = new File(carpetaFotos(), a);
    if (f.exists) out[a] = await f.base64();
  }
  return out;
}

/** Escribe las fotos de una copia de seguridad que falten en este celular. Devuelve cuántas escribió. */
export async function escribirFotosBase64(fotos: Record<string, string>) {
  let n = 0;
  for (const [nombre, b64] of Object.entries(fotos)) {
    // Solo nombres simples (evita rutas raras dentro del archivo de respaldo).
    if (!/^[\w-]+\.jpg$/.test(nombre)) continue;
    const f = new File(carpetaFotos(), nombre);
    if (f.exists) continue;
    f.create();
    await f.write(b64, { encoding: 'base64' });
    n++;
  }
  return n;
}

/** Contenido de una foto (para subirla a la nube). null si el archivo no está en este celular. */
export async function leerFoto(archivo: string): Promise<ArrayBuffer | null> {
  const f = new File(carpetaFotos(), archivo);
  return f.exists ? f.arrayBuffer() : null;
}

/** Descarga una foto de la nube a la carpeta de fotos, si aún no está. */
export async function descargarFoto(url: string, archivo: string) {
  if (!/^[\w-]+\.jpg$/.test(archivo)) return;
  const f = new File(carpetaFotos(), archivo);
  if (f.exists) return;
  await File.downloadFileAsync(url, f);
}

/** URI para mostrar una foto. En el celular el archivo está guardado localmente. */
export function useFotoUri(archivo: string): string | null {
  return fotoUri(archivo);
}

/** En el celular no hace nada (en el navegador libera la foto pendiente de subir). */
export function fotoSubida(_archivo: string) {}

/** En el celular no hace nada (en el navegador indica de qué finca pedir las fotos). */
export function usarFincaFotos(_fincaId: string) {}
