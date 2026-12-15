import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';

import { FOTO_PRINCIPAL_SQL } from '@/db/fotos';
import { datosHojaDeVida, datosInforme, datosInventario, datosSanitario } from '@/db/reportes';
import type { Mes } from '@/lib/finanzas';
import { fotoUri } from '@/lib/fotos-archivos';
import { htmlHojaDeVida, htmlInforme, htmlInventario, htmlSanitario } from '@/lib/reportes-html';

/** Convierte el HTML en PDF (en el celular, sin internet), le pone un nombre claro y abre "Compartir". */
async function generarYCompartir(html: string, nombre: string) {
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 }); // A4
  const limpio = nombre.replace(/[^\p{L}\p{N} _.-]/gu, '').trim() || 'reporte';
  const destino = new File(Paths.cache, `${limpio}.pdf`);
  if (destino.exists) destino.delete();
  new File(uri).copySync(destino);
  await Sharing.shareAsync(destino.uri, { mimeType: 'application/pdf', dialogTitle: nombre, UTI: 'com.adobe.pdf' });
}

async function fotoComoDataUri(db: SQLiteDatabase, animalId: string) {
  const row = await db.getFirstAsync<{ foto: string | null }>(`SELECT ${FOTO_PRINCIPAL_SQL} AS foto FROM animales a WHERE a.id = ?`, animalId);
  if (!row?.foto) return null;
  const f = new File(fotoUri(row.foto));
  return f.exists ? `data:image/jpeg;base64,${await f.base64()}` : null;
}

export async function compartirHojaDeVida(db: SQLiteDatabase, animalId: string) {
  const datos = await datosHojaDeVida(db, animalId, await fotoComoDataUri(db, animalId));
  if (!datos) throw new Error('Animal no encontrado');
  await generarYCompartir(htmlHojaDeVida(datos), `Hoja de vida ${datos.animal.arete}`);
}

export async function compartirInventario(db: SQLiteDatabase) {
  await generarYCompartir(htmlInventario(await datosInventario(db)), 'Inventario del hato');
}

export async function compartirSanitario(db: SQLiteDatabase, desde: string, hasta: string) {
  await generarYCompartir(htmlSanitario(await datosSanitario(db, desde, hasta)), `Registro sanitario ${desde} a ${hasta}`);
}

export async function compartirInforme(db: SQLiteDatabase, mes: Mes) {
  const datos = await datosInforme(db, mes);
  await generarYCompartir(htmlInforme(datos), `Informe ${datos.mes}`);
}
