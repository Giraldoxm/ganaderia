import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { listarInsumos } from '@/db/insumos';
import { listarPotreros } from '@/db/potreros';
import { estadoHato } from '@/db/reproduccion';
import { CONFIG_NOMBRE_FINCA, getConfig, setConfig } from '@/db/respaldo';
import { proximasDosis, retirosVigentes } from '@/db/sanidad';
import { parseISODate, today } from '@/lib/domain';
import { construirAgenda, textoNotificacion } from '@/lib/recordatorios';

/**
 * Recordatorios locales: se programan en el propio celular, así que llegan aunque no haya señal
 * y aunque la app esté cerrada. Se reprograman cada vez que se abre la app.
 */

const CANAL = 'recordatorios';
const DIAS_AGENDA = 30;
export const CONFIG_NOTIF_ACTIVAS = 'notif_activas';
export const CONFIG_NOTIF_HORA = 'notif_hora';
export const HORAS_NOTIF = [5, 6, 7, 12, 18];

let configurado = false;
let ultimaFirma = '';

/** Llamar una vez al iniciar la app. */
export async function configurarNotificaciones() {
  if (configurado) return;
  configurado = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CANAL, {
      name: 'Recordatorios de la finca',
      description: 'Partos, dosis, secado, palpaciones y fin de retiros',
      // eslint-disable-next-line import/namespace -- se reexporta con `export *` desde los tipos; el plugin no lo sigue
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#0F766E',
      vibrationPattern: [0, 250, 150, 250],
    });
  }
}

export type PreferenciasNotif = { activas: boolean; hora: number };

export async function leerPreferencias(db: SQLiteDatabase): Promise<PreferenciasNotif> {
  const [a, h] = await Promise.all([getConfig(db, CONFIG_NOTIF_ACTIVAS), getConfig(db, CONFIG_NOTIF_HORA)]);
  return { activas: a !== '0', hora: h ? Number(h) : 6 };
}

export async function guardarPreferencias(db: SQLiteDatabase, p: PreferenciasNotif) {
  await setConfig(db, CONFIG_NOTIF_ACTIVAS, p.activas ? '1' : '0');
  await setConfig(db, CONFIG_NOTIF_HORA, String(p.hora));
  ultimaFirma = ''; // forzar reprogramación
}

/** Pide permiso si hace falta. Devuelve true si se puede notificar. */
export async function pedirPermiso() {
  const actual = await Notifications.getPermissionsAsync();
  if (actual.granted) return true;
  if (!actual.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/**
 * Recalcula la agenda y reprograma las notificaciones de los próximos días.
 * Si nada cambió desde la última vez, no toca las ya programadas.
 */
export async function reprogramarRecordatorios(db: SQLiteDatabase) {
  if (Platform.OS === 'web') return 0; // los recordatorios son del celular
  await configurarNotificaciones();
  const pref = await leerPreferencias(db);
  const permiso = pref.activas && (await Notifications.getPermissionsAsync()).granted;

  if (!permiso) {
    if (ultimaFirma !== 'apagadas') {
      await Notifications.cancelAllScheduledNotificationsAsync();
      ultimaFirma = 'apagadas';
    }
    return 0;
  }

  const [hato, dosis, retiros, potreros, insumos, finca] = await Promise.all([
    estadoHato(db),
    proximasDosis(db, DIAS_AGENDA),
    retirosVigentes(db),
    listarPotreros(db),
    listarInsumos(db),
    getConfig(db, CONFIG_NOMBRE_FINCA),
  ]);
  const agenda = construirAgenda({ hato, dosis, retiros, potreros, insumos }, today(), DIAS_AGENDA);
  const firma = JSON.stringify([pref.hora, finca, agenda]);
  if (firma === ultimaFirma) return agenda.length;

  await Notifications.cancelAllScheduledNotificationsAsync();
  const ahora = Date.now();
  let programadas = 0;
  for (const dia of agenda) {
    const cuando = parseISODate(dia.fecha);
    cuando.setHours(pref.hora, 0, 0, 0);
    if (cuando.getTime() <= ahora) continue; // hoy, si ya pasó la hora, no se manda
    const { titulo, cuerpo } = textoNotificacion(dia, finca);
    await Notifications.scheduleNotificationAsync({
      content: { title: titulo, body: cuerpo, data: { url: '/alertas' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: cuando, channelId: CANAL },
    });
    programadas++;
  }
  ultimaFirma = firma;
  return programadas;
}

/** Envía una notificación de prueba en unos segundos. */
export async function notificacionDePrueba() {
  await configurarNotificaciones();
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Así llegarán los recordatorios', body: '• Parto probable hoy: la 125\n• Toca Aftosa: 12 animales' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3, channelId: CANAL },
  });
}
