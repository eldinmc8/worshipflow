-- Arreglo para la versión vieja de la app guardada en algunos teléfonos (2026-12-18).
-- finanzas_acceso tenía la llave (iglesia_id, usuario_id): con eso la base veía un segundo camino entre
-- usuarios e iglesias y la lectura del perfil de la versión vieja (`iglesias(...)` sin nombre) fallaba con
-- "No pudimos cargar tu cuenta" (PGRST201). La versión nueva ya nombra la relación; esto arregla también la vieja.
-- Se queda igual de protegido: una persona no puede tener acceso dos veces (índice único).
alter table public.finanzas_acceso add column if not exists id uuid not null default gen_random_uuid();
alter table public.finanzas_acceso drop constraint if exists finanzas_acceso_pkey;
alter table public.finanzas_acceso add constraint finanzas_acceso_pkey primary key (id);
create unique index if not exists finanzas_acceso_unico on public.finanzas_acceso (iglesia_id, usuario_id);
notify pgrst, 'reload schema';
