-- Ganadería · esquema del servidor (sincronización)
--
-- Las tablas de datos son COPIA de las del celular (src/db/migrations.ts), con dos columnas más:
--   finca_id           a qué finca pertenece la fila
--   server_updated_at  cuándo la recibió el servidor (cursor para que los celulares bajen cambios)
-- Reglas:
--   * Gana la fila con `updated_at` más reciente (igual que la copia de seguridad): un trigger
--     descarta las actualizaciones más viejas que lo guardado.
--   * Nunca se borra: `deleted_at` marca el borrado lógico.
--   * Cada usuario ve y escribe SOLO en las fincas de las que es miembro (RLS).
--   * Las restricciones de datos (CHECK, llaves entre tablas) las valida el celular; aquí se omiten
--     para que una sincronización no falle por el orden en que llegan las filas.

-- ---------- Fincas y miembros ----------

create table public.fincas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) default auth.uid()
);

create table public.finca_miembros (
  finca_id uuid not null references public.fincas (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- dueno: todo · editor (mayordomo): anotar y editar · lector: solo ver
  rol text not null check (rol in ('dueno', 'editor', 'lector')),
  created_at timestamptz not null default now(),
  primary key (finca_id, user_id)
);
create index finca_miembros_user_idx on public.finca_miembros (user_id);

-- Administradores de la plataforma (para el futuro panel de clientes): ven todas las fincas.
create table public.administradores (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- Funciones de permiso (security definer: evitan que las políticas se llamen a sí mismas).
create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.administradores a where a.user_id = (select auth.uid()));
$$;

create or replace function public.es_miembro(f uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.es_admin() or exists (
    select 1 from public.finca_miembros m where m.finca_id = f and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.puede_editar(f uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.es_admin() or exists (
    select 1 from public.finca_miembros m
    where m.finca_id = f and m.user_id = (select auth.uid()) and m.rol in ('dueno', 'editor')
  );
$$;

create or replace function public.es_dueno(f uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.es_admin() or exists (
    select 1 from public.finca_miembros m
    where m.finca_id = f and m.user_id = (select auth.uid()) and m.rol = 'dueno'
  );
$$;

alter table public.fincas enable row level security;
alter table public.finca_miembros enable row level security;
alter table public.administradores enable row level security;

create policy "ver mis fincas" on public.fincas for select to authenticated using (public.es_miembro(id));
create policy "renombrar mi finca" on public.fincas for update to authenticated
  using (public.es_dueno(id)) with check (public.es_dueno(id));

create policy "ver miembros de mis fincas" on public.finca_miembros for select to authenticated
  using (public.es_miembro(finca_id));
create policy "dueño gestiona miembros" on public.finca_miembros for all to authenticated
  using (public.es_dueno(finca_id)) with check (public.es_dueno(finca_id));

create policy "ver si soy admin" on public.administradores for select to authenticated
  using (user_id = (select auth.uid()));

-- Crear una finca: la crea y deja al usuario como dueño, en un solo paso.
create or replace function public.crear_finca(nombre text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  nueva uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Debes iniciar sesión';
  end if;
  insert into public.fincas (nombre, created_by) values (coalesce(nullif(trim(nombre), ''), 'Mi finca'), (select auth.uid()))
    returning id into nueva;
  insert into public.finca_miembros (finca_id, user_id, rol) values (nueva, (select auth.uid()), 'dueno');
  return nueva;
end;
$$;
revoke execute on function public.crear_finca(text) from public, anon;
grant execute on function public.crear_finca(text) to authenticated;

-- ---------- Reglas comunes de las tablas de datos ----------

-- Gana lo más reciente; la finca de una fila no cambia; marca cuándo llegó al servidor.
create or replace function public.sync_antes_de_guardar()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.updated_at <= old.updated_at then
      return null; -- llegó una versión igual o más vieja: se ignora
    end if;
    new.finca_id := old.finca_id;
  end if;
  new.server_updated_at := now();
  return new;
end;
$$;

-- ---------- Tablas de datos (mismas columnas que el celular) ----------

create table public.animales (
  id text primary key,
  finca_id uuid not null references public.fincas (id) on delete cascade,
  arete text,
  nombre text,
  sexo text,
  categoria text,
  raza text,
  fecha_nacimiento text,
  madre_id text,
  padre text,
  potrero text,
  origen text,
  estado text,
  notas text,
  created_at text not null,
  updated_at text not null,
  deleted_at text,
  server_updated_at timestamptz not null default now()
);
create index animales_sync_idx on public.animales (finca_id, server_updated_at);
create trigger animales_sync before insert or update on public.animales
  for each row execute function public.sync_antes_de_guardar();
alter table public.animales enable row level security;
create policy "ver" on public.animales for select to authenticated using (public.es_miembro(finca_id));
create policy "crear" on public.animales for insert to authenticated with check (public.puede_editar(finca_id));
create policy "editar" on public.animales for update to authenticated
  using (public.puede_editar(finca_id)) with check (public.puede_editar(finca_id));

create table public.ordenos (
  id text primary key,
  finca_id uuid not null references public.fincas (id) on delete cascade,
  fecha text,
  turno text,
  animal_id text,
  litros double precision,
  created_at text not null,
  updated_at text not null,
  deleted_at text,
  server_updated_at timestamptz not null default now()
);
create index ordenos_sync_idx on public.ordenos (finca_id, server_updated_at);
create trigger ordenos_sync before insert or update on public.ordenos
  for each row execute function public.sync_antes_de_guardar();
alter table public.ordenos enable row level security;
create policy "ver" on public.ordenos for select to authenticated using (public.es_miembro(finca_id));
create policy "crear" on public.ordenos for insert to authenticated with check (public.puede_editar(finca_id));
create policy "editar" on public.ordenos for update to authenticated
  using (public.puede_editar(finca_id)) with check (public.puede_editar(finca_id));

create table public.sanidad_eventos (
  id text primary key,
  finca_id uuid not null references public.fincas (id) on delete cascade,
  fecha text,
  tipo text,
  producto text,
  dosis text,
  motivo text,
  retiro_leche_dias integer,
  retiro_carne_dias integer,
  proxima_fecha text,
  proxima_atendida integer,
  notas text,
  created_at text not null,
  updated_at text not null,
  deleted_at text,
  server_updated_at timestamptz not null default now()
);
create index sanidad_eventos_sync_idx on public.sanidad_eventos (finca_id, server_updated_at);
create trigger sanidad_eventos_sync before insert or update on public.sanidad_eventos
  for each row execute function public.sync_antes_de_guardar();
alter table public.sanidad_eventos enable row level security;
create policy "ver" on public.sanidad_eventos for select to authenticated using (public.es_miembro(finca_id));
create policy "crear" on public.sanidad_eventos for insert to authenticated with check (public.puede_editar(finca_id));
create policy "editar" on public.sanidad_eventos for update to authenticated
  using (public.puede_editar(finca_id)) with check (public.puede_editar(finca_id));

create table public.sanidad_animales (
  id text primary key,
  finca_id uuid not null references public.fincas (id) on delete cascade,
  evento_id text,
  animal_id text,
  created_at text not null,
  updated_at text not null,
  deleted_at text,
  server_updated_at timestamptz not null default now()
);
create index sanidad_animales_sync_idx on public.sanidad_animales (finca_id, server_updated_at);
create trigger sanidad_animales_sync before insert or update on public.sanidad_animales
  for each row execute function public.sync_antes_de_guardar();
alter table public.sanidad_animales enable row level security;
create policy "ver" on public.sanidad_animales for select to authenticated using (public.es_miembro(finca_id));
create policy "crear" on public.sanidad_animales for insert to authenticated with check (public.puede_editar(finca_id));
create policy "editar" on public.sanidad_animales for update to authenticated
  using (public.puede_editar(finca_id)) with check (public.puede_editar(finca_id));

create table public.reproduccion_eventos (
  id text primary key,
  finca_id uuid not null references public.fincas (id) on delete cascade,
  animal_id text,
  fecha text,
  tipo text,
  metodo text,
  toro text,
  resultado text,
  dias_gestacion integer,
  cria_id text,
  notas text,
  created_at text not null,
  updated_at text not null,
  deleted_at text,
  server_updated_at timestamptz not null default now()
);
create index reproduccion_eventos_sync_idx on public.reproduccion_eventos (finca_id, server_updated_at);
create trigger reproduccion_eventos_sync before insert or update on public.reproduccion_eventos
  for each row execute function public.sync_antes_de_guardar();
alter table public.reproduccion_eventos enable row level security;
create policy "ver" on public.reproduccion_eventos for select to authenticated using (public.es_miembro(finca_id));
create policy "crear" on public.reproduccion_eventos for insert to authenticated with check (public.puede_editar(finca_id));
create policy "editar" on public.reproduccion_eventos for update to authenticated
  using (public.puede_editar(finca_id)) with check (public.puede_editar(finca_id));

create table public.pesajes (
  id text primary key,
  finca_id uuid not null references public.fincas (id) on delete cascade,
  animal_id text,
  fecha text,
  peso_kg double precision,
  tipo text,
  notas text,
  created_at text not null,
  updated_at text not null,
  deleted_at text,
  server_updated_at timestamptz not null default now()
);
create index pesajes_sync_idx on public.pesajes (finca_id, server_updated_at);
create trigger pesajes_sync before insert or update on public.pesajes
  for each row execute function public.sync_antes_de_guardar();
alter table public.pesajes enable row level security;
create policy "ver" on public.pesajes for select to authenticated using (public.es_miembro(finca_id));
create policy "crear" on public.pesajes for insert to authenticated with check (public.puede_editar(finca_id));
create policy "editar" on public.pesajes for update to authenticated
  using (public.puede_editar(finca_id)) with check (public.puede_editar(finca_id));

create table public.movimientos (
  id text primary key,
  finca_id uuid not null references public.fincas (id) on delete cascade,
  lote_id text,
  animal_id text,
  fecha text,
  tipo text,
  precio double precision,
  peso_kg double precision,
  contraparte text,
  causa text,
  potrero_origen text,
  potrero_destino text,
  notas text,
  created_at text not null,
  updated_at text not null,
  deleted_at text,
  server_updated_at timestamptz not null default now()
);
create index movimientos_sync_idx on public.movimientos (finca_id, server_updated_at);
create trigger movimientos_sync before insert or update on public.movimientos
  for each row execute function public.sync_antes_de_guardar();
alter table public.movimientos enable row level security;
create policy "ver" on public.movimientos for select to authenticated using (public.es_miembro(finca_id));
create policy "crear" on public.movimientos for insert to authenticated with check (public.puede_editar(finca_id));
create policy "editar" on public.movimientos for update to authenticated
  using (public.puede_editar(finca_id)) with check (public.puede_editar(finca_id));

create table public.fotos (
  id text primary key,
  finca_id uuid not null references public.fincas (id) on delete cascade,
  animal_id text,
  archivo text,
  principal integer,
  created_at text not null,
  updated_at text not null,
  deleted_at text,
  server_updated_at timestamptz not null default now()
);
create index fotos_sync_idx on public.fotos (finca_id, server_updated_at);
create trigger fotos_sync before insert or update on public.fotos
  for each row execute function public.sync_antes_de_guardar();
alter table public.fotos enable row level security;
create policy "ver" on public.fotos for select to authenticated using (public.es_miembro(finca_id));
create policy "crear" on public.fotos for insert to authenticated with check (public.puede_editar(finca_id));
create policy "editar" on public.fotos for update to authenticated
  using (public.puede_editar(finca_id)) with check (public.puede_editar(finca_id));

create table public.finanzas (
  id text primary key,
  finca_id uuid not null references public.fincas (id) on delete cascade,
  fecha text,
  tipo text,
  categoria text,
  monto double precision,
  descripcion text,
  created_at text not null,
  updated_at text not null,
  deleted_at text,
  server_updated_at timestamptz not null default now()
);
create index finanzas_sync_idx on public.finanzas (finca_id, server_updated_at);
create trigger finanzas_sync before insert or update on public.finanzas
  for each row execute function public.sync_antes_de_guardar();
alter table public.finanzas enable row level security;
create policy "ver" on public.finanzas for select to authenticated using (public.es_miembro(finca_id));
create policy "crear" on public.finanzas for insert to authenticated with check (public.puede_editar(finca_id));
create policy "editar" on public.finanzas for update to authenticated
  using (public.puede_editar(finca_id)) with check (public.puede_editar(finca_id));

create table public.precios_leche (
  id text primary key,
  finca_id uuid not null references public.fincas (id) on delete cascade,
  desde text,
  precio double precision,
  created_at text not null,
  updated_at text not null,
  deleted_at text,
  server_updated_at timestamptz not null default now()
);
create index precios_leche_sync_idx on public.precios_leche (finca_id, server_updated_at);
create trigger precios_leche_sync before insert or update on public.precios_leche
  for each row execute function public.sync_antes_de_guardar();
alter table public.precios_leche enable row level security;
create policy "ver" on public.precios_leche for select to authenticated using (public.es_miembro(finca_id));
create policy "crear" on public.precios_leche for insert to authenticated with check (public.puede_editar(finca_id));
create policy "editar" on public.precios_leche for update to authenticated
  using (public.puede_editar(finca_id)) with check (public.puede_editar(finca_id));

create table public.potreros (
  id text primary key,
  finca_id uuid not null references public.fincas (id) on delete cascade,
  nombre text,
  area_ha double precision,
  forraje text,
  dias_descanso integer,
  dias_ocupacion integer,
  notas text,
  created_at text not null,
  updated_at text not null,
  deleted_at text,
  server_updated_at timestamptz not null default now()
);
create index potreros_sync_idx on public.potreros (finca_id, server_updated_at);
create trigger potreros_sync before insert or update on public.potreros
  for each row execute function public.sync_antes_de_guardar();
alter table public.potreros enable row level security;
create policy "ver" on public.potreros for select to authenticated using (public.es_miembro(finca_id));
create policy "crear" on public.potreros for insert to authenticated with check (public.puede_editar(finca_id));
create policy "editar" on public.potreros for update to authenticated
  using (public.puede_editar(finca_id)) with check (public.puede_editar(finca_id));

create table public.potrero_labores (
  id text primary key,
  finca_id uuid not null references public.fincas (id) on delete cascade,
  potrero_id text,
  fecha text,
  tipo text,
  descripcion text,
  costo double precision,
  finanza_id text,
  created_at text not null,
  updated_at text not null,
  deleted_at text,
  server_updated_at timestamptz not null default now()
);
create index potrero_labores_sync_idx on public.potrero_labores (finca_id, server_updated_at);
create trigger potrero_labores_sync before insert or update on public.potrero_labores
  for each row execute function public.sync_antes_de_guardar();
alter table public.potrero_labores enable row level security;
create policy "ver" on public.potrero_labores for select to authenticated using (public.es_miembro(finca_id));
create policy "crear" on public.potrero_labores for insert to authenticated with check (public.puede_editar(finca_id));
create policy "editar" on public.potrero_labores for update to authenticated
  using (public.puede_editar(finca_id)) with check (public.puede_editar(finca_id));

create table public.insumos (
  id text primary key,
  finca_id uuid not null references public.fincas (id) on delete cascade,
  nombre text,
  categoria text,
  unidad text,
  stock_minimo double precision,
  notas text,
  created_at text not null,
  updated_at text not null,
  deleted_at text,
  server_updated_at timestamptz not null default now()
);
create index insumos_sync_idx on public.insumos (finca_id, server_updated_at);
create trigger insumos_sync before insert or update on public.insumos
  for each row execute function public.sync_antes_de_guardar();
alter table public.insumos enable row level security;
create policy "ver" on public.insumos for select to authenticated using (public.es_miembro(finca_id));
create policy "crear" on public.insumos for insert to authenticated with check (public.puede_editar(finca_id));
create policy "editar" on public.insumos for update to authenticated
  using (public.puede_editar(finca_id)) with check (public.puede_editar(finca_id));

create table public.insumo_movimientos (
  id text primary key,
  finca_id uuid not null references public.fincas (id) on delete cascade,
  insumo_id text,
  fecha text,
  tipo text,
  cantidad double precision,
  costo double precision,
  vencimiento text,
  origen text,
  origen_id text,
  finanza_id text,
  notas text,
  created_at text not null,
  updated_at text not null,
  deleted_at text,
  server_updated_at timestamptz not null default now()
);
create index insumo_movimientos_sync_idx on public.insumo_movimientos (finca_id, server_updated_at);
create trigger insumo_movimientos_sync before insert or update on public.insumo_movimientos
  for each row execute function public.sync_antes_de_guardar();
alter table public.insumo_movimientos enable row level security;
create policy "ver" on public.insumo_movimientos for select to authenticated using (public.es_miembro(finca_id));
create policy "crear" on public.insumo_movimientos for insert to authenticated with check (public.puede_editar(finca_id));
create policy "editar" on public.insumo_movimientos for update to authenticated
  using (public.puede_editar(finca_id)) with check (public.puede_editar(finca_id));

-- ---------- Fotos (archivos) ----------
-- Bucket privado. Ruta: <finca_id>/<archivo>. Solo los miembros de la finca las ven.
insert into storage.buckets (id, name, public) values ('fotos', 'fotos', false)
  on conflict (id) do nothing;

create policy "fotos: ver" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.es_miembro(((storage.foldername(name))[1])::uuid));
create policy "fotos: subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.puede_editar(((storage.foldername(name))[1])::uuid));
create policy "fotos: reemplazar" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and public.puede_editar(((storage.foldername(name))[1])::uuid));

-- ---------- Permisos de la API (las reglas finas las ponen las políticas RLS) ----------
grant usage on schema public to authenticated;
grant select, update on public.fincas to authenticated;
grant select, insert, update, delete on public.finca_miembros to authenticated;
grant select on public.administradores to authenticated;
grant select, insert, update on
  public.animales, public.ordenos, public.sanidad_eventos, public.sanidad_animales,
  public.reproduccion_eventos, public.pesajes, public.movimientos, public.fotos, public.finanzas,
  public.precios_leche, public.potreros, public.potrero_labores, public.insumos, public.insumo_movimientos
  to authenticated;
-- Los anónimos (sin sesión) no ven nada.
revoke all on all tables in schema public from anon;
