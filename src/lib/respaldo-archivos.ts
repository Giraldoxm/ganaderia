import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import {
  CONFIG_ULTIMO_RESPALDO,
  exportarDatos,
  getConfig,
  setConfig,
  validarRespaldo,
  type Respaldo,
} from '@/db/respaldo';
import { archivosDeFotos } from '@/db/fotos';
import { formatDate, today } from '@/lib/domain';
import { leerFotosBase64 } from '@/lib/fotos-archivos';

/** Copias automáticas que se conservan en el celular. */
const MAX_AUTOMATICAS = 7;
const CONFIG_ULTIMO_AUTO = 'ultimo_respaldo_auto';

function carpetaAutomaticas() {
  const dir = new Directory(Paths.document, 'respaldos');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

async function escribir(file: File, data: Respaldo) {
  if (file.exists) file.delete();
  file.create();
  await file.write(JSON.stringify(data));
}

/**
 * Crea el archivo de respaldo y abre el menú de compartir de Android
 * (Google Drive, WhatsApp, correo, guardar en el teléfono…).
 */
export async function compartirRespaldo(db: SQLiteDatabase, incluirFotos = true) {
  const data = await exportarDatos(db);
  if (incluirFotos) data.archivos = await leerFotosBase64(await archivosDeFotos(db));
  const hora = new Date().toTimeString().slice(0, 5).replace(':', '');
  const file = new File(Paths.cache, `ganaderia-respaldo-${today()}-${hora}.json`);
  await escribir(file, data);

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Compartir archivos no está disponible en este dispositivo.');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Guardar copia de seguridad',
  });
  await setConfig(db, CONFIG_ULTIMO_RESPALDO, new Date().toISOString());
}

/** Abre el selector de archivos y devuelve el respaldo leído y validado (o null si se canceló). */
export async function elegirRespaldo(): Promise<Respaldo | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', 'application/octet-stream'],
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets?.[0]) return null;
  return leerArchivo(new File(res.assets[0].uri));
}

async function leerArchivo(file: File): Promise<Respaldo> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    data = null;
  }
  return validarRespaldo(data);
}

export type CopiaLocal = {
  nombre: string;
  /** Fecha y hora local legible, ej: "21 nov 2026 · 18:30". */
  fecha: string;
  tipo: 'auto' | 'antes-de-restaurar';
  tamano: number;
  file: File;
};

function fechaDeNombre(nombre: string) {
  const m = nombre.match(/(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})/);
  return m ? `${formatDate(m[1])} · ${m[2]}:${m[3]}` : nombre;
}

/** Copias automáticas guardadas en el celular, de la más nueva a la más vieja. */
export function listarCopiasLocales(): CopiaLocal[] {
  return carpetaAutomaticas()
    .list()
    .filter((f): f is File => f instanceof File && f.name.endsWith('.json'))
    .map((file) => ({
      nombre: file.name,
      fecha: fechaDeNombre(file.name),
      tipo: file.name.startsWith('auto') ? ('auto' as const) : ('antes-de-restaurar' as const),
      tamano: file.info().size ?? 0,
      file,
    }))
    // Ordenar por la fecha del nombre (sin el prefijo), de la más nueva a la más vieja.
    .sort((a, b) => b.nombre.replace(/^\D+/, '').localeCompare(a.nombre.replace(/^\D+/, '')));
}

export function leerCopiaLocal(copia: CopiaLocal) {
  return leerArchivo(copia.file);
}

/** Guarda una copia local con un prefijo y borra las más viejas. */
async function guardarCopiaLocal(db: SQLiteDatabase, prefijo: string) {
  const data = await exportarDatos(db);
  const t = new Date();
  const hh = String(t.getHours()).padStart(2, '0');
  const mm = String(t.getMinutes()).padStart(2, '0');
  const ss = String(t.getSeconds()).padStart(2, '0');
  const stamp = `${today()}-${hh}${mm}${ss}`; // hora local: 2026-11-21-183005
  await escribir(new File(carpetaAutomaticas(), `${prefijo}-${stamp}.json`), data);
  for (const vieja of listarCopiasLocales().slice(MAX_AUTOMATICAS)) vieja.file.delete();
}

/**
 * Copia automática diaria dentro del celular. Protege contra errores (borrar algo sin querer),
 * pero NO contra perder el celular: para eso está la copia externa.
 */
export async function respaldoAutomaticoDiario(db: SQLiteDatabase) {
  if (Platform.OS === 'web') return; // en el computador, la nube es la copia
  const ultimo = await getConfig(db, CONFIG_ULTIMO_AUTO);
  if (ultimo === today()) return;
  const hayDatos = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM animales');
  if (!hayDatos?.n) return;
  await guardarCopiaLocal(db, 'auto');
  await setConfig(db, CONFIG_ULTIMO_AUTO, today());
}

/** Copia de seguridad justo antes de restaurar, por si el resultado no es el esperado. */
export function copiaAntesDeRestaurar(db: SQLiteDatabase) {
  return guardarCopiaLocal(db, 'antes-de-restaurar');
}
