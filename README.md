# Ganadería

App Android para la gestión ganadera de una finca de doble propósito. Funciona **100% sin internet**: todos los datos se guardan en el celular (SQLite).

## Stack

- Expo SDK 58 + React Native + TypeScript
- Expo Router (navegación por archivos en `src/app/`)
- expo-sqlite (base de datos local) con migraciones propias
- Fuente Plus Jakarta Sans, íconos Ionicons
- Paleta "Campo moderno": verde azulado `#0F766E`, ámbar `#F59E0B`, con modo claro y oscuro

## Probar en el celular

1. Instala **Expo Go** desde la Play Store.
2. Ejecuta `npm start`.
3. Escanea el código QR con Expo Go (el celular y el PC deben estar en la misma red Wi-Fi).

## Generar el APK

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```

Para obtener un `.apk` instalable directamente, configura el perfil `preview` en `eas.json` con `"android": { "buildType": "apk" }`.

## Pruebas

```bash
npm test
```

Prueban la lógica de la base de datos (animales, leche, sanidad, reproducción, pesajes, movimientos, potreros, insumos, fotos, copia de seguridad, finanzas y recordatorios) contra un SQLite real en Node. Están en `tests/`.

## Estructura

```
src/
  app/            Pantallas (Expo Router)
    (tabs)/       Inicio, Animales, Registrar, Alertas, Más
    animal/       Nuevo, detalle y edición de animal
    leche.tsx, leche/      Producción y registro de ordeño
    sanidad.tsx, sanidad/  Historial, registro y detalle de sanidad
    reproduccion.tsx, reproduccion/  Estado reproductivo del hato y registro de eventos
    pesajes.tsx, pesajes/  Pesos del hato y registro de pesajes
    movimientos.tsx, movimientos/  Ventas, compras, muertes y traslados
    potreros.tsx, potreros/  Rotación, ficha del potrero y labores
    insumos.tsx, insumos/    Inventario, compras, usos, conteos y vencimientos
    respaldo.tsx           Copia de seguridad
  components/     Componentes de UI reutilizables
  db/             Migraciones y consultas SQLite
  lib/domain.ts   Categorías, razas, fechas y edades
  lib/reproduccion.ts  Cálculo del estado reproductivo y alertas (gestación 283 días, secado 60 días antes)
  theme/          Colores, tipografía y espaciados
```

## Preparada para sincronizar

Para poder sumar más usuarios en el futuro, cada tabla usa:

- `id` de tipo UUID generado en el celular (nunca autoincrement),
- `created_at` y `updated_at`,
- `deleted_at` para el borrado lógico (no se borran filas).

Para cambiar el esquema, agrega una migración nueva al final de `src/db/migrations.ts`. Nunca edites una migración existente.

## Copia de seguridad

- **Crear copia y compartir**: genera un `.json` con todos los datos (incluidos los registros borrados, para que la combinación sea correcta) y abre el menú de compartir de Android.
- **Restaurar desde un archivo**: *combina* con los datos del celular; por cada registro gana el de `updated_at` más reciente. No borra nada. Sirve para pasar a un celular nuevo o juntar datos de dos celulares.
- **Copias automáticas**: una por día en el almacenamiento de la app (se guardan las últimas 7). "Volver aquí" *reemplaza* todos los datos por los de esa copia.
- Antes de cualquier restauración se guarda una copia del estado actual.
- Si pasan 7 días sin copia externa, Inicio muestra un aviso.

## Hoja de ruta

- [x] Animales: ficha, genealogía (madre/padre), categorías, filtros, búsqueda y fotos (cámara o galería, varias por animal)
- [x] Producción de leche: por vaca o total del hato, mañana/tarde/único, gráfica y ranking
- [x] Pesajes: uno o varios animales por jornada, ganancia diaria (g/día), gráfica de peso, peso al nacer desde el parto
- [x] Sanidad: vacunas, purgas, tratamientos a uno o varios animales, retiros de leche/carne y próximas dosis
- [x] Reproducción: celo, servicio (monta/IA), palpación, parto (crea la cría), aborto, secado; FPP, días abiertos, intervalo entre partos
- [x] Movimientos: ventas en lote (por kilo o por animal), compras (crean el animal), muertes con causa, traslados entre potreros; balance del año
- [x] Alertas: partos próximos, secar, palpar, repetición de celo, dosis pendientes y retiros
- [x] Copia de seguridad: archivo para compartir (Drive, WhatsApp, correo), restaurar combinando, copias automáticas diarias en el celular
- [x] Finanzas: balance mensual, ingresos de leche calculados (descuenta leche en retiro), ventas/compras automáticas, gastos por categoría, costo por litro, historial de precios
- [x] Recordatorios: una notificación diaria con partos, secado, palpaciones, celos, dosis y fin de retiros (sin señal)
- [x] Reportes PDF: informe mensual, inventario, registro sanitario y hoja de vida (con foto); se comparten por WhatsApp/correo
- [x] Tablero de decisiones: metas con semáforo, últimos 30 días vs. anteriores, vacas para revisar (descarte) y mejores vacas
- [x] Potreros: ficha (área, pasto, metas de descanso y ocupación), estado de rotación calculado con los traslados, carga animal (UGG/ha), labores con gasto automático en Finanzas, alertas y recordatorios para sacar el ganado y de potrero listo
- [x] Insumos: inventario de vacunas, medicamentos, alimento, sal, fertilizantes y pajillas; compras con gasto automático en Finanzas, usos y conteos; lotes con vencimiento (se gasta primero lo que vence antes); se descuentan solos al registrar sanidad o una inseminación; alertas de stock bajo y de vencimiento
- [ ] Sincronización multiusuario (Supabase)
