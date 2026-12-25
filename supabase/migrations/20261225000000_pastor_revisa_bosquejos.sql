-- El pastor revisa los bosquejos (pedido de Eldin, 2026-12-25).
--
-- En la iglesia de Eldin los colaboradores que predican mandan su mensaje al pastor, y él se los devuelve con
-- comentarios y correcciones antes de que vaya a Multimedia. Esto agrega:
--
-- 1. El rol de fábrica "Pastor" (usuarios.rol = 'pastor'): ve todos los eventos como el Supervisor y además revisa
--    los bosquejos. Un rol propio (Roles y permisos) también puede revisarlos con el permiso "revisar_bosquejos".
-- 2. La tabla revisiones_bosquejo: una fila por bosquejo (su bloque de Predicación) con en qué va (por_revisar ·
--    devuelto · aprobado), la copia que se mandó a revisar, los comentarios del pastor y la historia de idas y
--    vueltas. Nadie escribe en ella directo: solo con las funciones de abajo, que revisan quién es quién.
-- 3. El ajuste de cada iglesia "el visto bueno del pastor es obligatorio antes de enviarlo a Multimedia"
--    (iglesias.bosquejo_revision_obligatoria, apagado por defecto).
--
-- La app pregunta predicacion_estado(): mientras esto no se haya corrido, todo sigue como antes.
-- Requiere 20261108000000_marcar_predicacion.sql (wf_puedo_bosquejo) y 20261124000000_unirse_con_enlace.sql.

-- ---------- 1. El rol Pastor ----------
alter table public.usuarios drop constraint if exists usuarios_rol_check;
alter table public.usuarios add constraint usuarios_rol_check
  check (rol = any (array['admin', 'multimedia', 'musico', 'miembro', 'supervisor', 'pastor']));

-- Aprobar a quien pidió entrar con el enlace: igual que en 20261124000000_unirse_con_enlace.sql, ahora también como Pastor.
create or replace function public.wf_aprobar_solicitud(p_id uuid, p_rol text, p_rol_id uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_iglesia uuid := public.wf_iglesia_si_soy_admin();
  v_sol public.solicitudes_ingreso%rowtype;
begin
  if v_iglesia is null then raise exception 'Solo un administrador puede aprobar solicitudes.'; end if;
  if p_rol is null or p_rol not in ('admin', 'multimedia', 'musico', 'miembro', 'supervisor', 'pastor') then
    raise exception 'Rol no válido.';
  end if;
  if p_rol_id is not null and not exists (select 1 from public.roles_app r where r.id = p_rol_id and r.iglesia_id = v_iglesia) then
    raise exception 'Rol no válido.';
  end if;
  select * into v_sol from public.solicitudes_ingreso where id = p_id and iglesia_id = v_iglesia;
  if not found then raise exception 'Esa solicitud ya no existe.'; end if;
  if exists (select 1 from public.usuarios where email = v_sol.email) then
    raise exception 'Ya existe un miembro con el correo %.', v_sol.email;
  end if;
  insert into public.usuarios (id, email, nombre, rol, rol_id, estado, perfil_completo, iglesia_id)
  values (v_sol.usuario_id, v_sol.email, v_sol.nombre, case when p_rol_id is null then p_rol else 'miembro' end, p_rol_id, 'activo', true, v_iglesia);
  delete from public.solicitudes_ingreso where id = p_id;
end $$;
revoke execute on function public.wf_aprobar_solicitud(uuid, text, uuid) from public, anon;
grant execute on function public.wf_aprobar_solicitud(uuid, text, uuid) to authenticated;

-- ¿Esta persona revisa bosquejos? Rol Pastor, o un rol propio con "Revisar los bosquejos", y activa. A ellos les
-- llegan los avisos de "Bosquejo para revisar".
create or replace function public.wf_revisa_bosquejos(p_usuario uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_usuario is not null and exists (
    select 1 from public.usuarios u left join public.roles_app r on r.id = u.rol_id
    where u.id = p_usuario and u.estado = 'activo'
      and (u.rol = 'pastor' or r.permisos->>'revisar_bosquejos' = 'true')
  )
$$;
revoke execute on function public.wf_revisa_bosquejos(uuid) from public, anon, authenticated;

-- ¿Puedo devolver o aprobar un bosquejo? Los pastores, y el administrador (que puede todo).
create or replace function public.wf_puedo_revisar_bosquejos() returns boolean
language sql stable security definer set search_path = public as $$
  select public.wf_revisa_bosquejos(auth.uid()) or exists (
    select 1 from public.usuarios u left join public.roles_app r on r.id = u.rol_id
    where u.id = auth.uid() and u.estado = 'activo' and (u.rol = 'admin' or coalesce(r.protegido, false))
  )
$$;
revoke execute on function public.wf_puedo_revisar_bosquejos() from public, anon;
grant execute on function public.wf_puedo_revisar_bosquejos() to authenticated;

-- ---------- 2. Las revisiones ----------
create table if not exists public.revisiones_bosquejo (
  item_servicio_id uuid primary key references public.items_servicio(id) on delete cascade, -- el bloque de Predicación
  evento_id uuid not null references public.eventos(id) on delete cascade,
  iglesia_id uuid not null references public.iglesias(id) on delete cascade,
  estado text not null default 'por_revisar' check (estado in ('por_revisar', 'devuelto', 'aprobado')),
  copia jsonb not null default '{}'::jsonb,        -- el bosquejo tal como se mandó a revisar
  comentarios jsonb not null default '[]'::jsonb,  -- [{ id, parte, texto, original, sugerencia }] de la última revisión
  enviado_por uuid references public.usuarios(id) on delete set null,
  enviado_at timestamptz not null default now(),
  revisado_por uuid references public.usuarios(id) on delete set null,
  revisado_at timestamptz,
  historial jsonb not null default '[]'::jsonb,    -- [{ tipo: enviado|devuelto|aprobado, por, nombre, at, comentarios }]
  updated_at timestamptz not null default now()
);
create index if not exists revisiones_bosquejo_iglesia_idx on public.revisiones_bosquejo (iglesia_id, estado);
create index if not exists revisiones_bosquejo_evento_idx on public.revisiones_bosquejo (evento_id);

-- La ven quien predica en ese bloque (o arma el Setlist) y quien revisa. Se escribe solo con las funciones de abajo.
alter table public.revisiones_bosquejo enable row level security;
drop policy if exists "ver revisiones de bosquejos" on public.revisiones_bosquejo;
create policy "ver revisiones de bosquejos" on public.revisiones_bosquejo for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and (public.wf_puedo_revisar_bosquejos() or public.wf_puedo_bosquejo(item_servicio_id, evento_id)));
revoke insert, update, delete on public.revisiones_bosquejo from anon, authenticated;
grant select on public.revisiones_bosquejo to authenticated;
-- Para que la app se entere sola cuando el pastor devuelve un bosquejo (si se corre dos veces, no falla).
do $$ begin
  perform 1;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'revisiones_bosquejo') then
    alter publication supabase_realtime add table public.revisiones_bosquejo;
  end if;
end $$;

-- El bosquejo guardado, como lo lee la app (camelCase, igual que filaABosquejo en src/lib/bosquejos.js).
create or replace function public.wf_copia_bosquejo(b public.bosquejos) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('titulo', b.titulo, 'citaBase', b.cita_base, 'ideaCentral', b.idea_central, 'mostrarIdea', b.mostrar_idea,
    'puntos', b.puntos, 'conclusiones', b.conclusiones, 'guardadoAt', b.updated_at)
$$;
revoke execute on function public.wf_copia_bosquejo(public.bosquejos) from public, anon, authenticated;

-- Quien predica (o quien arma el Setlist) manda el bosquejo guardado al pastor. Volver a mandarlo (ya corregido)
-- reemplaza la copia y deja los comentarios anteriores, para que el pastor vea qué se arregló.
create or replace function public.bosquejo_pedir_revision(p_bloque uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b public.bosquejos;
  r public.revisiones_bosquejo;
  v_paso jsonb;
begin
  select * into b from public.bosquejos where item_servicio_id = p_bloque and iglesia_id = public.mi_iglesia_id();
  if not found or btrim(coalesce(b.titulo, '')) = '' then
    raise exception 'Primero escribe tu bosquejo (por lo menos el título).';
  end if;
  if not public.wf_puedo_bosquejo(p_bloque, b.evento_id) then perform public.wf_sin_permiso('mandar este bosquejo al pastor'); end if;
  v_paso := jsonb_build_object('tipo', 'enviado', 'por', auth.uid(), 'nombre', (select u.nombre from public.usuarios u where u.id = auth.uid()), 'at', now());
  insert into public.revisiones_bosquejo as rv (item_servicio_id, evento_id, iglesia_id, estado, copia, enviado_por, enviado_at, historial, updated_at)
  values (p_bloque, b.evento_id, b.iglesia_id, 'por_revisar', public.wf_copia_bosquejo(b), auth.uid(), now(), jsonb_build_array(v_paso), now())
  on conflict (item_servicio_id) do update
    set estado = 'por_revisar', copia = excluded.copia, enviado_por = excluded.enviado_por, enviado_at = excluded.enviado_at,
        historial = rv.historial || excluded.historial, updated_at = now()
  returning * into r;
  return to_jsonb(r);
end $$;
revoke execute on function public.bosquejo_pedir_revision(uuid) from public, anon;
grant execute on function public.bosquejo_pedir_revision(uuid) to authenticated;

-- El pastor lo devuelve con sus comentarios, o lo aprueba (con o sin comentarios). Cada comentario: la parte del
-- bosquejo a la que se refiere ("titulo", "punto:<id>", "conclusion:2", "general"…), lo que dice, y si quiere, cómo
-- quedaría esa parte (sugerencia) y cómo estaba cuando la leyó (original). Se limpian y se recortan aquí.
create or replace function public.bosquejo_devolver(p_bloque uuid, p_comentarios jsonb, p_aprobar boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r public.revisiones_bosquejo;
  v_coment jsonb;
  v_estado text := case when coalesce(p_aprobar, false) then 'aprobado' else 'devuelto' end;
begin
  if not public.wf_puedo_revisar_bosquejos() then perform public.wf_sin_permiso('revisar bosquejos'); end if;
  select * into r from public.revisiones_bosquejo where item_servicio_id = p_bloque and iglesia_id = public.mi_iglesia_id() for update;
  if not found then raise exception 'Este bosquejo no se ha mandado a revisar.'; end if;
  select coalesce(jsonb_agg(s.c order by s.n), '[]'::jsonb) into v_coment from (
    select t.n, jsonb_strip_nulls(jsonb_build_object(
      'id', left(coalesce(nullif(t.x->>'id', ''), gen_random_uuid()::text), 60),
      'parte', left(coalesce(nullif(t.x->>'parte', ''), 'general'), 80),
      'texto', nullif(left(btrim(coalesce(t.x->>'texto', '')), 2000), ''),
      'original', nullif(left(coalesce(t.x->>'original', ''), 4000), ''),
      'sugerencia', nullif(left(coalesce(t.x->>'sugerencia', ''), 4000), ''))) as c
    from jsonb_array_elements(case when jsonb_typeof(p_comentarios) = 'array' then p_comentarios else '[]'::jsonb end) with ordinality as t(x, n)
    where jsonb_typeof(t.x) = 'object' and t.n <= 80
      and (btrim(coalesce(t.x->>'texto', '')) <> '' or coalesce(t.x->>'sugerencia', '') <> '')
  ) s;
  if v_estado = 'devuelto' and jsonb_array_length(v_coment) = 0 then
    raise exception 'Para devolverlo, escribe por lo menos un comentario.';
  end if;
  update public.revisiones_bosquejo set
    estado = v_estado, comentarios = v_coment, revisado_por = auth.uid(), revisado_at = now(),
    historial = historial || jsonb_build_array(jsonb_build_object('tipo', v_estado, 'por', auth.uid(),
      'nombre', (select u.nombre from public.usuarios u where u.id = auth.uid()), 'at', now(), 'comentarios', jsonb_array_length(v_coment))),
    updated_at = now()
  where item_servicio_id = p_bloque
  returning * into r;
  return to_jsonb(r);
end $$;
revoke execute on function public.bosquejo_devolver(uuid, jsonb, boolean) from public, anon;
grant execute on function public.bosquejo_devolver(uuid, jsonb, boolean) to authenticated;

-- ---------- 3. El ajuste de la iglesia ----------
alter table public.iglesias add column if not exists bosquejo_revision_obligatoria boolean not null default false;

-- Lo que la app necesita saber (y la señal de que este SQL ya se corrió).
create or replace function public.predicacion_estado() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'version', 1,
    'revision_obligatoria', coalesce((select i.bosquejo_revision_obligatoria from public.iglesias i where i.id = public.mi_iglesia_id()), false),
    'pastores', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'nombre', u.nombre) order by u.nombre)
      from public.usuarios u where u.iglesia_id = public.mi_iglesia_id() and public.wf_revisa_bosquejos(u.id)), '[]'::jsonb),
    'soy_pastor', public.wf_revisa_bosquejos(auth.uid()),
    'puedo_revisar', public.wf_puedo_revisar_bosquejos()
  )
$$;
revoke execute on function public.predicacion_estado() from public, anon;
grant execute on function public.predicacion_estado() to authenticated;

-- Solo el administrador cambia el ajuste.
create or replace function public.predicacion_configurar(p_revision_obligatoria boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.usuarios u where u.id = auth.uid() and u.rol = 'admin' and u.estado = 'activo') then
    perform public.wf_sin_permiso('cambiar los ajustes de la predicación');
  end if;
  update public.iglesias set bosquejo_revision_obligatoria = coalesce(p_revision_obligatoria, false) where id = public.mi_iglesia_id();
  return public.predicacion_estado();
end $$;
revoke execute on function public.predicacion_configurar(boolean) from public, anon;
grant execute on function public.predicacion_configurar(boolean) to authenticated;
