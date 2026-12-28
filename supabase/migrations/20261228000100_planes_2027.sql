-- Planes nuevos para iglesias NUEVAS (Eldin, 2026-12-28). Las iglesias que ya existen (gratis o de pago) se quedan
-- exactamente como estaban: planes_version = 1. Las que se crean desde ahora nacen con planes_version = 2.
--
--   Versión 2:  Gratis 3 miembros · 1 grupo · 20 canciones · asistente 5 · 2 días en vivo al mes (práctica libre)
--               Ministerio 10 miembros · 2 grupos · canciones ilimitadas · asistente 30 · SIN plantillas de eventos
--               Crecimiento 30 miembros · 6 grupos · asistente 60 · plantillas de eventos
--               Iglesia todo ilimitado · asistente 100
--
-- Un "día en vivo" = un día (hora de la iglesia) en que la transmisión de verdad (no práctica) sumó 15 minutos o más.
-- Varios cultos el mismo día cuentan como uno. Sin días libres, la transmisión sale sola en modo práctica (marca de
-- agua "Modo práctica" en la pantalla). No se borra nada.

-- 1) Versión de planes por iglesia
alter table public.iglesias add column if not exists planes_version smallint not null default 1;
alter table public.iglesias alter column planes_version set default 2;
-- Sin prueba gratis: una iglesia nueva nace en Gratis, sin vencimiento y sin prueba por ofrecer (antes: Iglesia 14 días).
alter table public.iglesias alter column plan set default 'gratis';
alter table public.iglesias alter column plan_vence set default null;
alter table public.iglesias alter column en_prueba set default false;
alter table public.iglesias alter column prueba_usada set default true;

-- Nadie la cambia desde la app (solo el servidor, el editor SQL o el super admin). Sin "security definer" a propósito:
-- current_user es quien hace el cambio (authenticated/anon desde la app).
create or replace function public.wf_proteger_planes_version()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.planes_version is distinct from old.planes_version
     and current_user in ('authenticated', 'anon') and not public.soy_super_admin() then
    new.planes_version := old.planes_version;
  end if;
  return new;
end $$;
drop trigger if exists wf_proteger_planes_version on public.iglesias;
create trigger wf_proteger_planes_version before update on public.iglesias
  for each row execute function public.wf_proteger_planes_version();

-- 2) Límites por plan y versión (la versión 1 es la función de siempre, sin cambios)
create or replace function public.wf_limites_plan(p_plan text, p_version int)
returns jsonb language sql immutable as $$
  select case when coalesce(p_version, 1) < 2 then public.wf_limites_plan(p_plan)
  else case coalesce(p_plan, 'gratis')
    when 'iglesia' then jsonb_build_object('miembros', null, 'canciones', null, 'ministerios', null,
      'asistente', 100, 'modo_musico', true, 'plantillas', true, 'dias_en_vivo', null)
    when 'crecimiento' then jsonb_build_object('miembros', 30, 'canciones', null, 'ministerios', 6,
      'asistente', 60, 'modo_musico', true, 'plantillas', true, 'dias_en_vivo', null)
    when 'ministerio' then jsonb_build_object('miembros', 10, 'canciones', null, 'ministerios', 2,
      'asistente', 30, 'modo_musico', true, 'plantillas', false, 'dias_en_vivo', null)
    else jsonb_build_object('miembros', 3, 'canciones', 20, 'ministerios', 1,
      'asistente', 5, 'modo_musico', false, 'plantillas', false, 'dias_en_vivo', 2)
  end end
$$;

create or replace function public.wf_limites_iglesia(p_iglesia uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.wf_limites_plan(public.wf_plan_efectivo(i.id), i.planes_version) from public.iglesias i where i.id = p_iglesia
$$;
revoke execute on function public.wf_limites_iglesia(uuid) from public, anon;

create or replace function public.wf_limite(p_iglesia uuid, p_clave text)
returns integer language sql stable security definer set search_path = public as $$
  select (public.wf_limites_iglesia(p_iglesia) ->> p_clave)::int
$$;

create or replace function public.wf_tope_plantillas()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.iglesia_id is null or not coalesce(new.es_plantilla, false) then return new; end if;
  if tg_op = 'UPDATE' and coalesce(old.es_plantilla, false) then return new; end if;
  if not coalesce((public.wf_limites_iglesia(new.iglesia_id) ->> 'plantillas')::boolean, false) then
    raise exception '%', case when (select planes_version from public.iglesias where id = new.iglesia_id) >= 2
        then 'Las plantillas de eventos son parte de los planes Crecimiento e Iglesia. Mejora tu plan en Ajustes → Plan.'
        else 'Las plantillas de eventos son parte de los planes Ministerio, Crecimiento e Iglesia. Mejora tu plan en Ajustes → Plan.' end
      using errcode = 'P0001', hint = 'limite_plan_plantillas';
  end if;
  return new;
end $$;

-- 3) Días en vivo y modo práctica
alter table public.sesiones_en_vivo add column if not exists practica boolean not null default false;
alter table public.transmisiones add column if not exists practica boolean not null default false;
create index if not exists transmisiones_iglesia_inicio_idx on public.transmisiones (iglesia_id, inicio desc);

create or replace function public.wf_dias_en_vivo(p_iglesia uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_tz text; v_lim int; v_hoy date; v_usados int := 0; v_hoy_cuenta boolean := false;
begin
  select coalesce(nullif(zona_horaria, ''), 'Etc/GMT+6') into v_tz from public.iglesias where id = p_iglesia;
  if not found then return null; end if;
  v_lim := (public.wf_limites_iglesia(p_iglesia) ->> 'dias_en_vivo')::int;
  v_hoy := (now() at time zone v_tz)::date;
  select count(*) filter (where d.seg >= 900), coalesce(bool_or(d.dia = v_hoy and d.seg >= 900), false)
    into v_usados, v_hoy_cuenta
  from (
    select (t.inicio at time zone v_tz)::date as dia,
           sum(extract(epoch from (coalesce(t.ultima_actividad, t.inicio) - t.inicio))) as seg
    from public.transmisiones t
    where t.iglesia_id = p_iglesia and not t.practica
      and t.inicio >= (date_trunc('month', v_hoy::timestamp) at time zone v_tz)
    group by 1
  ) d;
  return jsonb_build_object('limite', v_lim, 'usados', v_usados, 'hoy_cuenta', v_hoy_cuenta,
    'quedan', case when v_lim is null then null else greatest(v_lim - v_usados, 0) end,
    'solo_practica', v_lim is not null and not v_hoy_cuenta and v_usados >= v_lim,
    'minutos_para_contar', 15);
end $$;
revoke execute on function public.wf_dias_en_vivo(uuid) from public, anon, authenticated;

-- Lo que la app pregunta antes de iniciar un culto.
create or replace function public.mis_dias_en_vivo()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.wf_dias_en_vivo(public.mi_iglesia_id())
$$;
revoke execute on function public.mis_dias_en_vivo() from public, anon;
grant execute on function public.mis_dias_en_vivo() to authenticated;

-- Al empezar una transmisión: si la iglesia ya no tiene días en vivo, sale en práctica aunque la app no lo pida.
-- Mientras dura, no cambia de práctica a culto. Al terminar, se limpia. Nunca traba el culto.
create or replace function public.wf_practica_en_vivo()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_activa boolean := new.evento_id is not null or coalesce(new.libre, false);
  v_antes boolean := tg_op = 'UPDATE' and (old.evento_id is not null or coalesce(old.libre, false));
begin
  if not v_activa then new.practica := false; return new; end if;
  if v_antes and old.evento_id is not distinct from new.evento_id and coalesce(old.libre, false) = coalesce(new.libre, false) then
    new.practica := coalesce(old.practica, false);
    return new;
  end if;
  begin
    if coalesce((public.wf_dias_en_vivo(new.iglesia_id) ->> 'solo_practica')::boolean, false) then
      new.practica := true;
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists wf_practica_en_vivo on public.sesiones_en_vivo;
create trigger wf_practica_en_vivo before insert or update on public.sesiones_en_vivo
  for each row execute function public.wf_practica_en_vivo();

-- La transmisión guarda si fue práctica, y ahora también se mide el tiempo de una transmisión sin evento.
create or replace function public.wf_anotar_transmision()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.evento_id is not null or coalesce(new.libre, false))
     and (tg_op = 'INSERT' or old.evento_id is distinct from new.evento_id or coalesce(old.libre, false) is distinct from coalesce(new.libre, false)) then
    insert into public.transmisiones (iglesia_id, evento_id, libre, practica)
      values (new.iglesia_id, new.evento_id, coalesce(new.libre, false), coalesce(new.practica, false));
  elsif tg_op = 'UPDATE' and (new.evento_id is not null or coalesce(new.libre, false))
        and (old.slide_actual->>'slideId') is distinct from (new.slide_actual->>'slideId')
        and new.slide_actual->>'slideId' is not null then
    -- Nunca debe trabar el cambio de diapositiva: si algo falla aquí, se ignora.
    begin
      update public.transmisiones set cambios = cambios + 1, ultima_actividad = now()
        where id = (select t.id from public.transmisiones t
                    where t.iglesia_id = new.iglesia_id and t.evento_id is not distinct from new.evento_id
                    order by t.inicio desc limit 1);
    exception when others then null;
    end;
  end if;
  return new;
end $$;

-- 4) mi_plan: lo de siempre + versión, límites según la versión y los días en vivo
create or replace function public.mi_plan()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_ig uuid := public.mi_iglesia_id(); v_plan text; r public.iglesias; v_lim jsonb;
begin
  if v_ig is null then return null; end if;
  select * into r from public.iglesias where id = v_ig;
  v_plan := public.wf_plan_efectivo(v_ig);
  v_lim := public.wf_limites_iglesia(v_ig);
  return jsonb_build_object(
    'iglesia_id', v_ig,
    'plan', v_plan,
    'version', coalesce(r.planes_version, 1),
    'plan_contratado', r.plan,
    'vence', r.plan_vence,
    'en_prueba', r.en_prueba and r.plan_vence is not null and r.plan_vence >= now(),
    'prueba_terminada', r.en_prueba and r.plan_vence is not null and r.plan_vence < now()
      and (r.paddle_suscripcion_id is null or coalesce(r.pago_estado, '') not in ('active', 'trialing', 'past_due', 'cancela_al_final')),
    'vencido', r.plan_vence is not null and r.plan_vence < now(),
    'periodo', r.plan_periodo,
    'pago_estado', r.pago_estado,
    'tiene_suscripcion', r.paddle_suscripcion_id is not null
      and coalesce(r.pago_estado, '') in ('active', 'trialing', 'past_due', 'cancela_al_final')
      and (r.plan_vence is null or r.plan_vence >= now()),
    'prueba_disponible', not r.prueba_usada and r.paddle_suscripcion_id is null
      and not (r.plan = 'iglesia' and r.plan_vence is null) and coalesce(r.planes_version, 1) < 2,
    'creada', r.created_at,
    'beneficio', case when r.grupo_beneficio is null then null else jsonb_build_object(
      'grupo', r.grupo_beneficio,
      'plazo_hasta', r.beneficio_plazo_hasta,
      'activado_en', r.beneficio_activado_en,
      'gratis_hasta', r.beneficio_gratis_hasta,
      'precio_hasta', r.beneficio_precio_hasta,
      'disponible', r.beneficio_activado_en is null and (r.beneficio_plazo_hasta is null or r.beneficio_plazo_hasta >= now()),
      'plazo_vencido', r.beneficio_activado_en is null and r.beneficio_plazo_hasta is not null and r.beneficio_plazo_hasta < now()
    ) end,
    'soy_admin', exists (select 1 from public.usuarios u where u.id = auth.uid() and u.rol = 'admin'),
    'limites', v_lim || jsonb_build_object('asistente', public.wf_limite_asistente(v_ig)),
    'dias_en_vivo', case when v_lim ->> 'dias_en_vivo' is null then null else public.wf_dias_en_vivo(v_ig) end,
    'uso', jsonb_build_object(
      'miembros', (select count(*) from public.usuarios where iglesia_id = v_ig and estado = 'activo'),
      'canciones', (select count(*) from public.canciones where iglesia_id = v_ig),
      'ministerios', (select count(*) from public.ministerios where iglesia_id = v_ig)
    )
  );
end $$;
