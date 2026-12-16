-- Reto de diciembre (pedido de Eldin, 2026-12-16).
--
-- Iglesias en plan Gratis que se quedaron atrás (sin beneficio, o de la lista de espera con el plazo vencido) ganan
-- 3 meses del plan Iglesia a $9.99 (sin mes gratis) si cumplen, con un culto de aquí al 31 de diciembre (el día que sea):
--   1) canciones propias, 2) 5 personas que usaron el Modo Músico, 3) grupos armados,
--   4) un culto con al menos 3 canciones, 5) usaron En vivo de verdad en ese culto, el día del culto
--      (al menos 30 minutos y 25 cambios de diapositiva: no basta con iniciar y terminar).
-- Al cumplir todo, reto_diciembre() le pone a la iglesia grupo_beneficio = 'reto_diciembre' (mismo camino que los
-- beneficios de lanzamiento: barra naranja, /web/pagar con el descuento, el aviso de Paddle lo marca activado).
-- Mientras el reto está abierto, la app les abre el Modo Músico aunque estén en Gratis (solo pantalla; ver planes.js).

-- 1) Quién ya usó el Modo Músico (una fila por persona, la primera vez) ---------------------------------------------
create table if not exists public.uso_modo_musico (
  usuario_id uuid primary key references public.usuarios(id) on delete cascade,
  iglesia_id uuid not null references public.iglesias(id) on delete cascade,
  primera_vez timestamptz not null default now()
);
create index if not exists uso_modo_musico_iglesia_idx on public.uso_modo_musico (iglesia_id);
alter table public.uso_modo_musico enable row level security; -- sin políticas: solo las funciones de abajo

create or replace function public.registrar_modo_musico()
returns void language sql volatile security definer set search_path = public as $$
  insert into public.uso_modo_musico (usuario_id, iglesia_id)
  select u.id, u.iglesia_id from public.usuarios u
  where u.id = auth.uid() and u.estado = 'activo' and u.iglesia_id is not null
  on conflict (usuario_id) do nothing;
$$;
revoke execute on function public.registrar_modo_musico() from public, anon;
grant execute on function public.registrar_modo_musico() to authenticated;

-- 1b) Cuánto se usó cada transmisión: cambios de diapositiva y última actividad -----------------------------------
alter table public.transmisiones
  add column if not exists cambios integer not null default 0,
  add column if not exists ultima_actividad timestamptz;

create or replace function public.wf_anotar_transmision() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.evento_id is not null or coalesce(new.libre, false))
     and (tg_op = 'INSERT' or old.evento_id is distinct from new.evento_id or coalesce(old.libre, false) is distinct from coalesce(new.libre, false)) then
    insert into public.transmisiones (iglesia_id, evento_id, libre) values (new.iglesia_id, new.evento_id, coalesce(new.libre, false));
  elsif tg_op = 'UPDATE' and new.evento_id is not null and (old.slide_actual->>'slideId') is distinct from (new.slide_actual->>'slideId')
        and new.slide_actual->>'slideId' is not null then
    -- Nunca debe trabar el cambio de diapositiva: si algo falla aquí, se ignora.
    begin
      update public.transmisiones set cambios = cambios + 1, ultima_actividad = now()
      where id = (select t.id from public.transmisiones t
                  where t.iglesia_id = new.iglesia_id and t.evento_id = new.evento_id
                  order by t.inicio desc limit 1);
    exception when others then null;
    end;
  end if;
  return new;
end $$;

-- 2) El beneficio lo puede poner reto_diciembre() (además del aviso de Paddle y el super admin) -------------------
create or replace function public.wf_proteger_beneficio()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') and not public.soy_super_admin()
     and coalesce(current_setting('wf.beneficio_reto', true), '') <> '1' then
    if new.grupo_beneficio is distinct from old.grupo_beneficio
       or new.beneficio_plazo_hasta is distinct from old.beneficio_plazo_hasta
       or new.beneficio_activado_en is distinct from old.beneficio_activado_en
       or new.beneficio_gratis_hasta is distinct from old.beneficio_gratis_hasta
       or new.beneficio_precio_hasta is distinct from old.beneficio_precio_hasta
    then
      raise exception 'El beneficio de lanzamiento solo lo cambia WorshipFlow.';
    end if;
  end if;
  return new;
end $$;

-- 3) La página de pago reconoce el grupo nuevo ----------------------------------------------------------------------
create or replace function public.beneficio_para_pago(p_iglesia uuid)
returns text language sql stable security definer set search_path = public as $$
  select i.grupo_beneficio
  from public.iglesias i
  where i.id = p_iglesia
    and i.grupo_beneficio in ('fase_1', 'fase_2', 'lista_espera', 'reto_diciembre')
    and i.beneficio_activado_en is null
    and (i.beneficio_plazo_hasta is null or i.beneficio_plazo_hasta >= now());
$$;
revoke execute on function public.beneficio_para_pago(uuid) from public;
grant execute on function public.beneficio_para_pago(uuid) to anon, authenticated;

-- 4) Estado del reto de MI iglesia (y lo otorga al cumplir todo) ----------------------------------------------------
create or replace function public.reto_diciembre()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_ig uuid := public.mi_iglesia_id();
  r public.iglesias;
  v_cierre constant timestamptz := '2027-01-01 12:00:00+00'; -- el 31 de diciembre ya terminó en toda América
  v_plazo constant timestamptz := '2027-01-15 12:00:00+00';  -- hasta cuándo pueden activar el beneficio ganado
  v_desde constant date := '2026-12-16';
  v_hasta constant date := '2026-12-31';
  ev record;
  v_tz text;
  v_fab text[];
  v_ganado boolean;
  v_abierto boolean := now() < v_cierre;
  v_min_cambios constant int := 25;
  v_min_minutos constant int := 30;
  v_canciones int; v_musicos int; v_grupos int; v_cantos int := 0; v_dom_culto date; v_dom_vivo date;
  v_cambios int := 0; v_minutos int := 0; t record;
begin
  if v_ig is null or auth.uid() is null then return null; end if;
  select * into r from public.iglesias where id = v_ig;
  v_ganado := coalesce(r.grupo_beneficio = 'reto_diciembre', false);
  if not v_ganado then
    if not v_abierto
       or public.wf_plan_efectivo(v_ig) <> 'gratis'
       or (r.paddle_suscripcion_id is not null and coalesce(r.pago_estado, '') in ('active', 'trialing', 'past_due', 'cancela_al_final'))
       or not (r.grupo_beneficio is null
               or (r.grupo_beneficio = 'lista_espera' and r.beneficio_activado_en is null
                   and r.beneficio_plazo_hasta is not null and r.beneficio_plazo_hasta < now()))
    then
      return jsonb_build_object('elegible', false);
    end if;
  end if;

  v_tz := coalesce(r.zona_horaria, 'Etc/GMT+6');
  select coalesce(array_agg(lower(trim(c.titulo))), '{}') into v_fab
    from public.canciones_de_fabrica cf join public.canciones c on c.id = cf.cancion_id;
  select count(*) into v_canciones from public.canciones c where c.iglesia_id = v_ig and not lower(trim(c.titulo)) = any(v_fab);
  select count(*) into v_musicos from public.uso_modo_musico m join public.usuarios u on u.id = m.usuario_id
    where m.iglesia_id = v_ig and u.iglesia_id = v_ig and u.estado = 'activo';
  select count(*) into v_grupos from public.ministerios where iglesia_id = v_ig;

  -- Cualquier evento de aquí a fin de diciembre (no el culto de ejemplo) con al menos 3 canciones; En vivo cuenta
  -- si se usó para ese evento el mismo día del evento (cada iglesia transmite el día que tiene culto).
  for ev in
    select e.id, e.fecha, count(it.id)::int as n from public.eventos e
    join public.items_servicio it on it.evento_id = e.id and it.tipo = 'cancion'
    where e.iglesia_id = v_ig and not e.es_plantilla and e.fecha between v_desde and v_hasta
      and coalesce(e.titulo, '') <> 'Culto de ejemplo'
    group by e.id, e.fecha order by e.fecha
  loop
    if ev.n > v_cantos then v_cantos := ev.n; end if;
    if ev.n >= 3 and v_dom_culto is null then v_dom_culto := ev.fecha; end if;
    for t in
      select tr.cambios, coalesce(floor(extract(epoch from (tr.ultima_actividad - tr.inicio)) / 60), 0)::int as minutos
      from public.transmisiones tr
      where tr.iglesia_id = v_ig and tr.evento_id = ev.id and (tr.inicio at time zone v_tz)::date = ev.fecha
    loop
      if t.cambios > v_cambios then v_cambios := t.cambios; end if;
      if t.minutos > v_minutos then v_minutos := t.minutos; end if;
      if ev.n >= 3 and v_dom_vivo is null and t.cambios >= v_min_cambios and t.minutos >= v_min_minutos then v_dom_vivo := ev.fecha; end if;
    end loop;
  end loop;

  if not v_ganado and v_abierto and v_canciones > 0 and v_musicos >= 5 and v_grupos > 0 and v_dom_culto is not null and v_dom_vivo is not null then
    perform set_config('wf.beneficio_reto', '1', true);
    update public.iglesias set grupo_beneficio = 'reto_diciembre', beneficio_plazo_hasta = v_plazo,
      beneficio_activado_en = null, beneficio_gratis_hasta = null, beneficio_precio_hasta = null
      where id = v_ig;
    perform set_config('wf.beneficio_reto', '', true);
    v_ganado := true;
    select * into r from public.iglesias where id = v_ig;
  end if;

  return jsonb_build_object(
    'elegible', true,
    'abierto', v_abierto,
    'cierre', v_cierre,
    'ganado', v_ganado,
    'activado', v_ganado and r.beneficio_activado_en is not null,
    'plazo_hasta', case when v_ganado then r.beneficio_plazo_hasta end,
    'modo_musico', v_abierto,
    'domingo', coalesce(v_dom_vivo, v_dom_culto),
    'pasos', jsonb_build_object(
      'canciones', v_canciones, 'musicos', v_musicos, 'grupos', v_grupos,
      'cantos_domingo', v_cantos, 'culto', v_dom_culto is not null, 'vivo', v_dom_vivo is not null,
      'vivo_cambios', v_cambios, 'vivo_minutos', v_minutos,
      'meta_cambios', v_min_cambios, 'meta_minutos', v_min_minutos)
  );
end $$;
revoke execute on function public.reto_diciembre() from public, anon;
grant execute on function public.reto_diciembre() to authenticated;

-- 5) Para Eldin (super admin): cómo va cada iglesia del reto --------------------------------------------------------
create or replace function public.reto_diciembre_resumen()
returns table (iglesia_id uuid, nombre text, musicos bigint, ganado boolean, activado boolean)
language sql stable security definer set search_path = public as $$
  select i.id, i.nombre,
    (select count(*) from public.uso_modo_musico m where m.iglesia_id = i.id),
    coalesce(i.grupo_beneficio = 'reto_diciembre', false),
    coalesce(i.grupo_beneficio = 'reto_diciembre' and i.beneficio_activado_en is not null, false)
  from public.iglesias i
  where public.soy_super_admin()
    and (i.grupo_beneficio = 'reto_diciembre' or exists (select 1 from public.uso_modo_musico m where m.iglesia_id = i.id))
  order by 5 desc, 4 desc, 3 desc, 2;
$$;
revoke execute on function public.reto_diciembre_resumen() from public, anon;
grant execute on function public.reto_diciembre_resumen() to authenticated;
