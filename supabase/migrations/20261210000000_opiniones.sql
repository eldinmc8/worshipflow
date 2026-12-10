-- Opiniones con estrellas (Eldin, 2026-12-10). Burbuja en Inicio: 1-5 estrellas + opinión. Las de 4-5 con permiso
-- de publicar quedan "pendiente" hasta que el super admin las aprueba en la Consola; solo las aprobadas salen en la
-- página web (opiniones_publicas, sin sesión). Las de 1-3 nunca salen: son para mejorar.
create table if not exists public.opiniones (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.usuarios(id) on delete cascade,
  iglesia_id uuid default public.mi_iglesia_id() references public.iglesias(id) on delete cascade,
  estrellas int not null check (estrellas between 1 and 5),
  texto text not null default '' check (char_length(texto) <= 600),
  permite_publicar boolean not null default false,
  nombre_publico text check (char_length(nombre_publico) <= 80),
  iglesia_publica text check (char_length(iglesia_publica) <= 120),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'oculta')),
  creada_en timestamptz not null default now(),
  revisada_en timestamptz,
  constraint opiniones_un_voto unique (usuario_id)
);
alter table public.opiniones enable row level security;

drop policy if exists opiniones_insertar on public.opiniones;
create policy opiniones_insertar on public.opiniones for insert to authenticated
  with check (usuario_id = auth.uid() and iglesia_id = public.mi_iglesia_id() and estado = 'pendiente' and revisada_en is null);
drop policy if exists opiniones_leer on public.opiniones;
create policy opiniones_leer on public.opiniones for select to authenticated
  using (usuario_id = auth.uid() or public.soy_super_admin());
drop policy if exists opiniones_revisar on public.opiniones;
create policy opiniones_revisar on public.opiniones for update to authenticated
  using (public.soy_super_admin()) with check (public.soy_super_admin());
drop policy if exists opiniones_borrar on public.opiniones;
create policy opiniones_borrar on public.opiniones for delete to authenticated
  using (public.soy_super_admin());

-- ¿Le sale la burbuja? Tiene cuenta hace 7 días o más, no ha opinado y su iglesia ya proyectó alguna vez.
create or replace function public.puedo_opinar()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.usuarios u
    where u.id = auth.uid()
      and u.created_at <= now() - interval '7 days'
      and public.mi_iglesia_id() is not null
      and not exists (select 1 from public.opiniones o where o.usuario_id = u.id)
      and (exists (select 1 from public.sesiones_en_vivo s where s.iglesia_id = public.mi_iglesia_id())
           or exists (select 1 from public.transmisiones t where t.iglesia_id = public.mi_iglesia_id()))
  );
$$;
revoke execute on function public.puedo_opinar() from public;
grant execute on function public.puedo_opinar() to authenticated;

-- Lo que ve la página web: solo aprobadas, 4-5 estrellas y con permiso. Sin correos ni ids.
create or replace function public.opiniones_publicas()
returns table (nombre text, iglesia text, estrellas int, texto text, fecha timestamptz)
language sql stable security definer set search_path = public as $$
  select o.nombre_publico, o.iglesia_publica, o.estrellas, o.texto, o.creada_en
  from public.opiniones o
  where o.estado = 'aprobada' and o.permite_publicar and o.estrellas >= 4 and char_length(trim(o.texto)) > 0
  order by o.creada_en desc
  limit 30;
$$;
revoke execute on function public.opiniones_publicas() from public;
grant execute on function public.opiniones_publicas() to anon, authenticated;
