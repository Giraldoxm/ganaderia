// Base de datos SQLite en memoria con la misma API que usa la app (expo-sqlite).
import { DatabaseSync } from 'node:sqlite';

export async function nuevaDb() {
  const raw = new DatabaseSync(':memory:');
  const flat = (p) => (p.length === 1 && Array.isArray(p[0]) ? p[0] : p);
  const db = {
    execAsync: async (sql) => raw.exec(sql),
    getFirstAsync: async (sql, ...p) => raw.prepare(sql).get(...flat(p)) ?? null,
    getAllAsync: async (sql, ...p) => raw.prepare(sql).all(...flat(p)),
    runAsync: async (sql, ...p) => raw.prepare(sql).run(...flat(p)),
    withExclusiveTransactionAsync: async (fn) => {
      raw.exec('BEGIN');
      try {
        await fn(db);
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
  const { migrate } = await import('@/db/migrations');
  await migrate(db);
  return db;
}

export const BASE_ANIMAL = {
  nombre: null, raza: null, fecha_nacimiento: null, madre_id: null, padre: null,
  potrero: null, origen: 'nacido', estado: 'activo', notas: null,
};
