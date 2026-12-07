import 'expo-sqlite/localStorage/install';

import { createClient, type Session } from '@supabase/supabase-js';
import type { SQLiteDatabase } from 'expo-sqlite';
import { AppState, Platform } from 'react-native';

import type { Fila, Tabla } from '@/db/respaldo';
import {
  fincaVinculada,
  sincronizar,
  type FilaNube,
  type Remoto,
} from '@/db/sync';
import { descargarFoto, existeFoto, leerFoto } from '@/lib/fotos-archivos';

/**
 * Conexión con el servidor (Supabase). La dirección y la clave publicable no son secretas:
 * lo que cada usuario puede ver o cambiar lo deciden las reglas del servidor (RLS).
 */
const URL_NUBE = 'https://hetigshtwhfczydeylvk.supabase.co';
const CLAVE_PUBLICABLE = 'sb_publishable_Y6vtdtRIUcvJxeDDXg3RNA_ew-TN-Ya';
const BUCKET_FOTOS = 'fotos';

export const supabase = createClient(URL_NUBE, CLAVE_PUBLICABLE, {
  auth: {
    storage: localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// En el celular, renovar la sesión solo mientras la app está abierta.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (estado) => {
    if (estado === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

export type Rol = 'dueno' | 'editor' | 'lector';
export type FincaNube = { id: string; nombre: string; rol: Rol };

/** Traduce los errores del servidor a algo que se entienda. */
export function mensajeError(e: unknown): string {
  const m = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e);
  if (/invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/email not confirmed/i.test(m)) return 'Falta confirmar el correo: abre el enlace que te llegó.';
  if (/already registered|already been registered/i.test(m)) return 'Ese correo ya tiene cuenta. Usa "Entrar".';
  if (/password should be at least/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.';
  if (/rate limit/i.test(m)) return 'Demasiados intentos. Espera unos minutos.';
  if (/network|fetch|timed out|failed to fetch/i.test(m)) return 'Sin conexión a internet. Se intentará de nuevo más tarde.';
  return m;
}

export async function sesionActual(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function entrar(correo: string, clave: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: correo.trim(), password: clave });
  if (error) throw error;
}

/** Crea la cuenta. Devuelve true si ya quedó con sesión; false si falta confirmar el correo. */
export async function registrarse(correo: string, clave: string) {
  const { data, error } = await supabase.auth.signUp({ email: correo.trim(), password: clave });
  if (error) throw error;
  return !!data.session;
}

export async function salir() {
  await supabase.auth.signOut();
}

export async function misFincas(): Promise<FincaNube[]> {
  const { data, error } = await supabase.from('finca_miembros').select('rol, fincas(id, nombre)');
  if (error) throw error;
  return (data ?? []).flatMap((m) => {
    const f = m.fincas as unknown as { id: string; nombre: string } | null;
    return f ? [{ id: f.id, nombre: f.nombre, rol: m.rol as Rol }] : [];
  });
}

export async function crearFinca(nombre: string): Promise<FincaNube> {
  const { data, error } = await supabase.rpc('crear_finca', { nombre });
  if (error) throw error;
  return { id: data as string, nombre: nombre.trim() || 'Mi finca', rol: 'dueno' };
}

function remotoSupabase(fincaId: string): Remoto {
  return {
    async subir(tabla, filas) {
      const { error } = await supabase.from(tabla).upsert(filas, { onConflict: 'id' });
      if (error) throw error;
    },
    async bajar(tabla, desde, limite) {
      let q = supabase
        .from(tabla)
        .select('*')
        .eq('finca_id', fincaId)
        .order('server_updated_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(limite);
      if (desde) {
        q =
          desde.id === null
            ? q.gte('server_updated_at', desde.ts)
            : q.or(
                `server_updated_at.gt."${desde.ts}",and(server_updated_at.eq."${desde.ts}",id.gt."${desde.id}")`
              );
      }
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as FilaNube[];
    },
  };
}

/** Sube los archivos de las fotos antes de subir sus registros. */
function subirArchivos(fincaId: string) {
  return async (tabla: Tabla, filas: Fila[]) => {
    if (tabla !== 'fotos') return;
    for (const f of filas) {
      if (f.deleted_at) continue;
      const archivo = String(f.archivo);
      const datos = await leerFoto(archivo);
      if (!datos) continue;
      const { error } = await supabase.storage
        .from(BUCKET_FOTOS)
        .upload(`${fincaId}/${archivo}`, datos, { contentType: 'image/jpeg', upsert: false });
      // Si ya estaba arriba (otro intento la subió), no es un error.
      if (error && !/exists|duplicate/i.test(error.message)) throw error;
    }
  };
}

/** Descarga las fotos que este celular aún no tiene. */
async function bajarArchivos(db: SQLiteDatabase, fincaId: string) {
  if (Platform.OS === 'web') return;
  const filas = await db.getAllAsync<{ archivo: string }>('SELECT archivo FROM fotos WHERE deleted_at IS NULL');
  const faltan = filas.map((f) => f.archivo).filter((a) => !existeFoto(a));
  for (let i = 0; i < faltan.length; i += 50) {
    const lote = faltan.slice(i, i + 50);
    const { data, error } = await supabase.storage
      .from(BUCKET_FOTOS)
      .createSignedUrls(
        lote.map((a) => `${fincaId}/${a}`),
        600
      );
    if (error) throw error;
    for (const [j, d] of (data ?? []).entries()) {
      if (d.signedUrl) await descargarFoto(d.signedUrl, lote[j]).catch(() => {});
    }
  }
}

// ---------- Estado de la sincronización (para mostrarlo en pantalla) ----------

export type EstadoNube = { sincronizando: boolean; error: string | null; cambio: number };
let estado: EstadoNube = { sincronizando: false, error: null, cambio: 0 };
const oyentes = new Set<(e: EstadoNube) => void>();

function publicar(parcial: Partial<EstadoNube>) {
  estado = { ...estado, ...parcial };
  for (const o of oyentes) o(estado);
}

export function estadoNube() {
  return estado;
}

export function escucharNube(o: (e: EstadoNube) => void) {
  oyentes.add(o);
  return () => {
    oyentes.delete(o);
  };
}

let enCurso: Promise<void> | null = null;

/**
 * Sincroniza si este celular está vinculado a una finca y hay sesión. No lanza errores:
 * quedan en `estadoNube().error`. Si ya hay una sincronización andando, espera esa.
 */
export function sincronizarAhora(db: SQLiteDatabase): Promise<void> {
  if (enCurso) return enCurso;
  enCurso = (async () => {
    try {
      const finca = await fincaVinculada(db);
      if (!finca || !(await sesionActual())) return;
      publicar({ sincronizando: true });
      const lector = (await db.getFirstAsync<{ valor: string }>("SELECT valor FROM config WHERE clave = 'sync_rol'"))
        ?.valor === 'lector';
      if (lector) await db.runAsync('DELETE FROM sync_cola');
      const r = await sincronizar(db, remotoSupabase(finca.id), finca.id, subirArchivos(finca.id));
      await bajarArchivos(db, finca.id);
      publicar({ error: null, cambio: estado.cambio + (r.bajadas > 0 ? 1 : 0) });
    } catch (e) {
      publicar({ error: mensajeError(e) });
    } finally {
      publicar({ sincronizando: false });
      enCurso = null;
    }
  })();
  return enCurso;
}
