import { randomUUID } from 'expo-crypto';
import { useEffect, useSyncExternalStore } from 'react';

import { BUCKET_FOTOS, supabase } from '@/lib/supabase';

/**
 * Fotos en el navegador (computador). No hay carpeta de archivos como en el celular:
 * - Las fotos ya subidas se muestran directo desde la nube (con un enlace temporal).
 * - Una foto nueva se guarda en el navegador hasta que la sincronización la sube.
 */

const LADO_MAX = 1280;
const PREFIJO = 'foto_pendiente_';
const DURACION_ENLACE = 60 * 60 * 24; // 1 día

let fincaId: string | null = null;
const enlaces = new Map<string, string>();
const porPedir = new Set<string>();
const oyentes = new Set<() => void>();
let version = 0;
let programado: ReturnType<typeof setTimeout> | null = null;

function avisar() {
  version++;
  for (const o of oyentes) o();
}

export function usarFincaFotos(id: string) {
  if (fincaId === id) return;
  fincaId = id;
  enlaces.clear();
  avisar();
}

/** Pide juntos los enlaces de las fotos que se están mostrando. */
function pedirEnlace(archivo: string) {
  if (!fincaId || enlaces.has(archivo) || porPedir.has(archivo)) return;
  porPedir.add(archivo);
  programado ??= setTimeout(async () => {
    programado = null;
    const lote = [...porPedir];
    porPedir.clear();
    const { data } = await supabase.storage.from(BUCKET_FOTOS).createSignedUrls(
      lote.map((a) => `${fincaId}/${a}`),
      DURACION_ENLACE
    );
    for (const [i, d] of (data ?? []).entries()) if (d.signedUrl) enlaces.set(lote[i], d.signedUrl);
    avisar();
  }, 50);
}

const pendiente = (archivo: string) => localStorage.getItem(PREFIJO + archivo);

export function fotoUri(archivo: string) {
  const b64 = pendiente(archivo);
  if (b64) return `data:image/jpeg;base64,${b64}`;
  return enlaces.get(archivo) ?? '';
}

export function useFotoUri(archivo: string): string | null {
  useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => version
  );
  const uri = fotoUri(archivo);
  useEffect(() => {
    if (!uri) pedirEnlace(archivo);
  }, [uri, archivo]);
  return uri || null;
}

export function existeFoto(archivo: string) {
  return pendiente(archivo) !== null;
}

export class PermisoDenegadoError extends Error {}

/** Elige fotos del computador, las reduce y las deja listas para subir. */
export async function tomarFotos(_origen: 'camara' | 'galeria'): Promise<string[]> {
  const ImagePicker = await import('expo-image-picker');
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    allowsMultipleSelection: true,
    selectionLimit: 6,
  });
  if (res.canceled) return [];
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  const archivos: string[] = [];
  for (const a of res.assets) {
    const ctx = ImageManipulator.manipulate(a.uri);
    if (Math.max(a.width, a.height) > LADO_MAX) ctx.resize(a.width >= a.height ? { width: LADO_MAX } : { height: LADO_MAX });
    const img = await ctx.renderAsync();
    const r = await img.saveAsync({ compress: 0.6, format: SaveFormat.JPEG, base64: true });
    if (!r.base64) continue;
    const nombre = `${randomUUID()}.jpg`;
    try {
      localStorage.setItem(PREFIJO + nombre, r.base64);
    } catch {
      throw new Error('El navegador no tiene espacio para más fotos. Espera a que se sincronicen e intenta de nuevo.');
    }
    archivos.push(nombre);
  }
  avisar();
  return archivos;
}

/** Contenido de una foto pendiente de subir. */
export async function leerFoto(archivo: string): Promise<ArrayBuffer | null> {
  const b64 = pendiente(archivo);
  if (!b64) return null;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

/** Ya está en la nube: se libera el espacio del navegador. */
export function fotoSubida(archivo: string) {
  localStorage.removeItem(PREFIJO + archivo);
}

// En el navegador no se descargan archivos: se muestran desde la nube.
export async function descargarFoto(_url: string, _archivo: string) {}

// La copia de seguridad con archivo es solo del celular.
export async function leerFotosBase64(_archivos: string[]) {
  return {} as Record<string, string>;
}
export async function escribirFotosBase64(_fotos: Record<string, string>) {
  return 0;
}
