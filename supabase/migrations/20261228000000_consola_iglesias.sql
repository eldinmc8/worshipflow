-- Consola de iglesias nueva (Eldin, 2026-12-28: "la actual es muy vaga… algo más moderno, que sea funcional").
--
-- 1. El último uso DE VERDAD. Antes se contaba el día en que cada quien inició sesión; como la app se queda con la
--    sesión abierta, alguien que la usa cada semana salía como si llevara un mes sin entrar. Ahora también cuenta la
--    última vez que la app renovó su sesión (auth.sessions), cosa que hace sola mientras se está usando.
--    resumen_plataforma() lo avisa con 'uso_real' = true y usuarios_iglesia_plataforma() lo da por persona.
-- 2. consola_notas: notas de Eldin sobre cada iglesia. Solo las ve el super admin.
-- 3. consola_atendidos: lo que ya marcó "Listo" en Hoy, para que valga en todos sus equipos.
--
-- Se puede correr más de una vez sin problema. No borra ni cambia datos de ninguna iglesia.

create or replace function public.resumen_plataforma() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare
  v jsonb;
  v_fab text[]; -- títulos de las canciones de fábrica: esas no cuentan como "canciones nuevas" de la iglesia
begin
  if not public.soy_super_admin() then
    raise exception 'Solo el super administrador puede ver la consola.' using errcode = '42501';
  end if;
  select coalesce(array_agg(lower(trim(c.titulo))), '{}') into v_fab
    from public.canciones_de_fabrica cf join public.canciones c on c.id = cf.cancion_id;
  with uso as (
    select u.iglesia_id, max(x.ultimo) as ultimo,
           count(*) filter (where x.ultimo is null) as nunca,
           count(*) filter (where x.ultimo > now() - interval '7 days') as semana
    from public.usuarios u
    left join auth.users au on au.id = u.id
    left join (select s.user_id, max(greatest(s.updated_at, s.refreshed_at at time zone 'utc')) as ultimo from auth.sessions s group by s.user_id) se on se.user_id = u.id
    cross join lateral (select greatest(au.last_sign_in_at, se.ultimo) as ultimo) x
    group by u.iglesia_id
  )
  select coalesce(jsonb_agg(fila order by fila->>'nombre'), '[]'::jsonb) into v
  from (
    select jsonb_build_object(
      'id', i.id, 'nombre', i.nombre, 'slug', i.slug, 'activa', i.activa, 'creada', i.created_at,
      'zona_horaria', i.zona_horaria, 'logo_url', i.logo_url, 'limite_asistente', i.limite_asistente_diario,
      'usuarios', (select count(*) from public.usuarios u where u.iglesia_id = i.id),
      'usuarios_activos', (select count(*) from public.usuarios u where u.iglesia_id = i.id and u.estado = 'activo'),
      'usuarios_nuevos_30d', (select count(*) from public.usuarios u where u.iglesia_id = i.id and u.created_at > now() - interval '30 days'),
      'uso_real', true,
      'ultimo_ingreso', uso.ultimo,
      'nunca_entraron', coalesce(uso.nunca, 0),
      'ingresaron_7d', coalesce(uso.semana, 0),
      'canciones', (select count(*) from public.canciones c where c.iglesia_id = i.id),
      'canciones_propias', (select count(*) from public.canciones c where c.iglesia_id = i.id and not lower(trim(c.titulo)) = any(v_fab)),
      'canciones_nuevas_7d', (select count(*) from public.canciones c where c.iglesia_id = i.id and not lower(trim(c.titulo)) = any(v_fab) and c.created_at > now() - interval '7 days'),
      'canciones_nuevas_30d', (select count(*) from public.canciones c where c.iglesia_id = i.id and not lower(trim(c.titulo)) = any(v_fab) and c.created_at > now() - interval '30 days'),
      'ultima_cancion', (select max(c.created_at) from public.canciones c where c.iglesia_id = i.id and not lower(trim(c.titulo)) = any(v_fab)),
      'eventos', (select count(*) from public.eventos e where e.iglesia_id = i.id and not e.es_plantilla),
      'eventos_proximos', (select count(*) from public.eventos e where e.iglesia_id = i.id and not e.es_plantilla and e.fecha >= (now() at time zone coalesce(i.zona_horaria, 'Etc/GMT+6'))::date),
      'eventos_creados_30d', (select count(*) from public.eventos e where e.iglesia_id = i.id and not e.es_plantilla and e.created_at > now() - interval '30 days'),
      'plantillas', (select count(*) from public.eventos e where e.iglesia_id = i.id and e.es_plantilla),
      'proximo_evento', (select jsonb_build_object('titulo', e.titulo, 'fecha', e.fecha, 'hora', e.hora) from public.eventos e
                         where e.iglesia_id = i.id and not e.es_plantilla and e.fecha >= (now() at time zone coalesce(i.zona_horaria, 'Etc/GMT+6'))::date
                         order by e.fecha, e.hora nulls last limit 1),
      'ultimo_evento', (select max(e.fecha) from public.eventos e where e.iglesia_id = i.id and not e.es_plantilla and e.fecha < (now() at time zone coalesce(i.zona_horaria, 'Etc/GMT+6'))::date),
      'ultimo_evento_creado', (select max(e.created_at) from public.eventos e where e.iglesia_id = i.id and not e.es_plantilla),
      'ministerios', (select count(*) from public.ministerios m where m.iglesia_id = i.id),
      'ultima_transmision', greatest(
        (select max(t.inicio) from public.transmisiones t where t.iglesia_id = i.id),
        (select s.updated_at from public.sesiones_en_vivo s where s.iglesia_id = i.id and (s.evento_id is not null or s.libre))),
      'transmisiones_30d', (select count(*) from public.transmisiones t where t.iglesia_id = i.id and t.inicio > now() - interval '30 days'),
      'en_vivo_ahora', exists (select 1 from public.sesiones_en_vivo s where s.iglesia_id = i.id and (s.evento_id is not null or s.libre)),
      'bosquejos_30d', (select count(*) from public.bosquejos b where b.iglesia_id = i.id and b.enviado_at > now() - interval '30 days'),
      'asistente_30d', (select coalesce(sum(ua.mensajes), 0) from public.uso_asistente ua where ua.iglesia_id = i.id and ua.fecha > current_date - 30)
    ) as fila
    from public.iglesias i left join uso on uso.iglesia_id = i.id
  ) x;
  return v;
end $$;
revoke execute on function public.resumen_plataforma() from public, anon;
grant execute on function public.resumen_plataforma() to authenticated;

-- El equipo de una iglesia con la última vez que cada quien la abrió (mismas columnas de siempre).
create or replace function public.usuarios_iglesia_plataforma(p_iglesia uuid)
returns table (id uuid, nombre text, email text, rol text, estado text, creado timestamptz, ultimo_ingreso timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.soy_super_admin() then
    raise exception 'Solo el super administrador puede ver la consola.' using errcode = '42501';
  end if;
  return query
    select u.id, u.nombre, u.email, u.rol, u.estado, u.created_at,
           greatest(au.last_sign_in_at, (select max(greatest(s.updated_at, s.refreshed_at at time zone 'utc')) from auth.sessions s where s.user_id = u.id))
    from public.usuarios u left join auth.users au on au.id = u.id
    where u.iglesia_id = p_iglesia
    order by 7 desc nulls last, u.nombre;
end $$;
revoke execute on function public.usuarios_iglesia_plataforma(uuid) from public, anon;
grant execute on function public.usuarios_iglesia_plataforma(uuid) to authenticated;

create table if not exists public.consola_notas (
  id uuid primary key default gen_random_uuid(),
  iglesia_id uuid not null references public.iglesias(id) on delete cascade,
  texto text not null check (char_length(texto) between 1 and 2000),
  creada_en timestamptz not null default now()
);
create index if not exists consola_notas_iglesia_idx on public.consola_notas (iglesia_id, creada_en desc);
alter table public.consola_notas enable row level security;
drop policy if exists "Solo el super admin" on public.consola_notas;
create policy "Solo el super admin" on public.consola_notas for all to authenticated
  using ((select public.soy_super_admin())) with check ((select public.soy_super_admin()));

create table if not exists public.consola_atendidos (
  clave text primary key check (char_length(clave) between 1 and 120),
  en timestamptz not null default now()
);
alter table public.consola_atendidos enable row level security;
drop policy if exists "Solo el super admin" on public.consola_atendidos;
create policy "Solo el super admin" on public.consola_atendidos for all to authenticated
  using ((select public.soy_super_admin())) with check ((select public.soy_super_admin()));

revoke all on public.consola_notas, public.consola_atendidos from anon;
grant select, insert, update, delete on public.consola_notas, public.consola_atendidos to authenticated;
