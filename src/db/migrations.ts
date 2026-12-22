import type { SQLiteDatabase } from 'expo-sqlite';
import { transaccion } from '@/db/transaccion';

/**
 * Migraciones de la base de datos local.
 *
 * Reglas para que la app pueda sincronizar en el futuro (varios usuarios):
 *  - Toda tabla usa `id TEXT` con un UUID generado en el celular (nunca autoincrement).
 *  - Toda tabla tiene `created_at`, `updated_at` (ISO 8601) y `deleted_at` (borrado lógico).
 *  - Nunca se borra una fila físicamente: se marca `deleted_at`.
 *
 * Para cambiar el esquema, AGREGA una nueva migración al final. Nunca edites una existente.
 */
const MIGRATIONS: string[] = [
  // 1 — Animales
  `
  CREATE TABLE animales (
    id TEXT PRIMARY KEY NOT NULL,
    arete TEXT NOT NULL,
    nombre TEXT,
    sexo TEXT NOT NULL CHECK (sexo IN ('H', 'M')),
    categoria TEXT NOT NULL,
    raza TEXT,
    fecha_nacimiento TEXT,
    madre_id TEXT REFERENCES animales(id),
    padre TEXT,
    potrero TEXT,
    origen TEXT NOT NULL DEFAULT 'nacido' CHECK (origen IN ('nacido', 'comprado')),
    estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'vendido', 'muerto')),
    notas TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX idx_animales_arete ON animales (arete);
  CREATE INDEX idx_animales_categoria ON animales (categoria);
  CREATE INDEX idx_animales_madre ON animales (madre_id);
  `,

  // 2 — Leche y sanidad
  `
  CREATE TABLE ordenos (
    id TEXT PRIMARY KEY NOT NULL,
    fecha TEXT NOT NULL,
    turno TEXT NOT NULL CHECK (turno IN ('manana', 'tarde', 'unico')),
    animal_id TEXT REFERENCES animales(id), -- NULL = total del hato (sin detalle por vaca)
    litros REAL NOT NULL CHECK (litros >= 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX idx_ordenos_fecha ON ordenos (fecha);
  CREATE INDEX idx_ordenos_animal ON ordenos (animal_id, fecha);

  CREATE TABLE sanidad_eventos (
    id TEXT PRIMARY KEY NOT NULL,
    fecha TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('vacuna', 'purga', 'vitamina', 'tratamiento', 'otro')),
    producto TEXT NOT NULL,
    dosis TEXT,
    motivo TEXT,
    retiro_leche_dias INTEGER NOT NULL DEFAULT 0,
    retiro_carne_dias INTEGER NOT NULL DEFAULT 0,
    proxima_fecha TEXT,
    proxima_atendida INTEGER NOT NULL DEFAULT 0,
    notas TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX idx_sanidad_fecha ON sanidad_eventos (fecha);

  CREATE TABLE sanidad_animales (
    id TEXT PRIMARY KEY NOT NULL,
    evento_id TEXT NOT NULL REFERENCES sanidad_eventos(id),
    animal_id TEXT NOT NULL REFERENCES animales(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX idx_sanidad_animales_evento ON sanidad_animales (evento_id);
  CREATE INDEX idx_sanidad_animales_animal ON sanidad_animales (animal_id);
  `,

  // 3 — Reproducción
  `
  CREATE TABLE reproduccion_eventos (
    id TEXT PRIMARY KEY NOT NULL,
    animal_id TEXT NOT NULL REFERENCES animales(id),
    fecha TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('celo', 'servicio', 'palpacion', 'parto', 'aborto', 'secado')),
    metodo TEXT CHECK (metodo IS NULL OR metodo IN ('monta', 'ia')),  -- servicio
    toro TEXT,                                                       -- servicio: toro o pajilla
    resultado TEXT,                    -- palpación: prenada/vacia · parto: vivo/muerto
    dias_gestacion INTEGER,            -- palpación positiva: gestación estimada
    cria_id TEXT REFERENCES animales(id), -- parto: cría registrada
    notas TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX idx_reproduccion_animal ON reproduccion_eventos (animal_id, fecha);
  `,

  // 4 — Configuración local del celular (no se sincroniza ni va en los respaldos)
  `
  CREATE TABLE config (
    clave TEXT PRIMARY KEY NOT NULL,
    valor TEXT
  );
  `,

  // 5 — Pesajes
  `
  CREATE TABLE pesajes (
    id TEXT PRIMARY KEY NOT NULL,
    animal_id TEXT NOT NULL REFERENCES animales(id),
    fecha TEXT NOT NULL,
    peso_kg REAL NOT NULL CHECK (peso_kg > 0),
    tipo TEXT NOT NULL DEFAULT 'control' CHECK (tipo IN ('nacimiento', 'destete', 'control', 'venta')),
    notas TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX idx_pesajes_animal ON pesajes (animal_id, fecha);
  CREATE INDEX idx_pesajes_fecha ON pesajes (fecha);
  `,

  // 6 — Movimientos (ventas, compras, muertes, traslados). Una fila por animal; lote_id agrupa.
  `
  CREATE TABLE movimientos (
    id TEXT PRIMARY KEY NOT NULL,
    lote_id TEXT NOT NULL,
    animal_id TEXT NOT NULL REFERENCES animales(id),
    fecha TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('venta', 'compra', 'muerte', 'traslado')),
    precio REAL CHECK (precio IS NULL OR precio >= 0),   -- valor de ESTE animal (COP)
    peso_kg REAL CHECK (peso_kg IS NULL OR peso_kg > 0),
    contraparte TEXT,      -- comprador o vendedor
    causa TEXT,            -- muerte
    potrero_origen TEXT,   -- traslado
    potrero_destino TEXT,  -- traslado
    notas TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX idx_movimientos_animal ON movimientos (animal_id);
  CREATE INDEX idx_movimientos_lote ON movimientos (lote_id);
  CREATE INDEX idx_movimientos_fecha ON movimientos (fecha);
  `,

  // 7 — Fotos de animales (el archivo vive en la carpeta "fotos" de la app; aquí solo el nombre)
  `
  CREATE TABLE fotos (
    id TEXT PRIMARY KEY NOT NULL,
    animal_id TEXT NOT NULL REFERENCES animales(id),
    archivo TEXT NOT NULL,
    principal INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX idx_fotos_animal ON fotos (animal_id);
  `,

  // 8 — Finanzas: ingresos/gastos manuales e historial del precio de la leche
  `
  CREATE TABLE finanzas (
    id TEXT PRIMARY KEY NOT NULL,
    fecha TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('ingreso', 'gasto')),
    categoria TEXT NOT NULL,
    monto REAL NOT NULL CHECK (monto > 0),
    descripcion TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX idx_finanzas_fecha ON finanzas (fecha);

  CREATE TABLE precios_leche (
    id TEXT PRIMARY KEY NOT NULL,
    desde TEXT NOT NULL,              -- rige desde esta fecha (inclusive)
    precio REAL NOT NULL CHECK (precio > 0),  -- COP por litro
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX idx_precios_leche_desde ON precios_leche (desde);
  `,

  // 9 — Potreros y sus labores. Los animales se enlazan por NOMBRE (animales.potrero), igual que
  // los traslados, para que los datos anteriores sigan funcionando sin conversión.
  `
  CREATE TABLE potreros (
    id TEXT PRIMARY KEY NOT NULL,
    nombre TEXT NOT NULL,
    area_ha REAL CHECK (area_ha IS NULL OR area_ha > 0),
    forraje TEXT,                    -- pasto principal
    dias_descanso INTEGER CHECK (dias_descanso IS NULL OR dias_descanso > 0),   -- meta de descanso
    dias_ocupacion INTEGER CHECK (dias_ocupacion IS NULL OR dias_ocupacion > 0), -- máximo de ocupación
    notas TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX idx_potreros_nombre ON potreros (nombre COLLATE NOCASE);

  CREATE TABLE potrero_labores (
    id TEXT PRIMARY KEY NOT NULL,
    potrero_id TEXT NOT NULL REFERENCES potreros(id),
    fecha TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('fertilizacion', 'fumigacion', 'limpieza', 'siembra', 'cercas', 'otro')),
    descripcion TEXT,
    costo REAL CHECK (costo IS NULL OR costo > 0),
    finanza_id TEXT,                 -- gasto creado en finanzas por el costo
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX idx_potrero_labores_potrero ON potrero_labores (potrero_id, fecha);
  `,

  // 10 — Insumos (inventario). El stock no se guarda: se calcula sumando los movimientos.
  `
  CREATE TABLE insumos (
    id TEXT PRIMARY KEY NOT NULL,
    nombre TEXT NOT NULL,
    categoria TEXT NOT NULL CHECK (categoria IN ('vacuna', 'medicamento', 'alimento', 'sal', 'fertilizante', 'semen', 'otro')),
    unidad TEXT NOT NULL,
    stock_minimo REAL CHECK (stock_minimo IS NULL OR stock_minimo >= 0),
    notas TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE insumo_movimientos (
    id TEXT PRIMARY KEY NOT NULL,
    insumo_id TEXT NOT NULL REFERENCES insumos(id),
    fecha TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('entrada', 'salida', 'ajuste')),
    -- entrada/salida: positiva · ajuste (conteo físico): la diferencia, con signo
    cantidad REAL NOT NULL CHECK ((tipo = 'ajuste' AND cantidad <> 0) OR cantidad > 0),
    costo REAL CHECK (costo IS NULL OR costo > 0),   -- entrada: valor total pagado (COP)
    vencimiento TEXT,                                 -- entrada: vencimiento del lote
    origen TEXT NOT NULL DEFAULT 'manual' CHECK (origen IN ('manual', 'sanidad', 'reproduccion')),
    origen_id TEXT,                                   -- evento que generó el consumo
    finanza_id TEXT,                                  -- gasto creado en finanzas por la compra
    notas TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX idx_insumo_mov_insumo ON insumo_movimientos (insumo_id, fecha);
  CREATE INDEX idx_insumo_mov_origen ON insumo_movimientos (origen, origen_id);
  `,

  // 11 — Sincronización con la nube: cola de filas cambiadas por subir.
  // Los triggers anotan TODO cambio (formularios, restaurar copia…), salvo los que llegan de la
  // nube (sync_bandera.aplicando = 1), para no devolverlos. Tablas locales: no se sincronizan ni van
  // en los respaldos (por eso `seq` puede ser autoincremental). Si se agrega una tabla de datos
  // nueva, su migración debe crear también sus dos triggers.
  `
  CREATE TABLE sync_cola (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    tabla TEXT NOT NULL,
    fila_id TEXT NOT NULL
  );
  CREATE TABLE sync_bandera (aplicando INTEGER NOT NULL);
  INSERT INTO sync_bandera (aplicando) VALUES (0);
  ${[
    'animales',
    'ordenos',
    'sanidad_eventos',
    'sanidad_animales',
    'reproduccion_eventos',
    'pesajes',
    'movimientos',
    'fotos',
    'finanzas',
    'precios_leche',
    'potreros',
    'potrero_labores',
    'insumos',
    'insumo_movimientos',
  ]
    .map((t) =>
      ['INSERT', 'UPDATE']
        .map(
          (op) => `
  CREATE TRIGGER ${t}_sync_${op.toLowerCase()} AFTER ${op} ON ${t}
  WHEN (SELECT aplicando FROM sync_bandera) = 0
  BEGIN INSERT INTO sync_cola (tabla, fila_id) VALUES ('${t}', NEW.id); END;`
        )
        .join('')
    )
    .join('\n')}
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

export async function migrate(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;

  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version];
    await transaccion(db, async (txn) => {
      await txn.execAsync(sql);
      await txn.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
    version++;
  }
}
