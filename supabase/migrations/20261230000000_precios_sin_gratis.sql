-- Precios 2027 sin plan Gratis (Eldin, 2026-12-30): Ministerio $17.99, Crecimiento $39.99 e Iglesia $63.99 al mes.
--
-- * Iglesias que se crean desde ahora: planes_version = 3. No hay plan Gratis: sin pagar quedan "sin plan".
-- * Iglesias que ya existían en Gratis (versiones 1 y 2): conservan su Gratis hasta el 31 de marzo de 2027 (3 meses; fin del día,
--   hora de Guatemala = 2027-04-01 06:00 UTC). Desde entonces quedan "sin plan" igual que las nuevas.
-- * Las que pagan o están en prueba/beneficio NO cambian: mismo plan, mismos límites, mismo precio en Paddle.
--
-- "Sin plan" = 3 miembros, 20 canciones, 1 grupo, asistente 5 al día, 0 días en vivo: pueden preparar todo y ensayar en
-- modo práctica (la proyección sale con la marca de agua, trigger wf_practica_en_vivo), pero no transmitir el culto.
-- Nada de lo guardado se borra. Internamente el plan sigue llamándose 'gratis' (no cambian triggers ni consola).

create or replace function public.wf_fin_gratis()
returns timestamptz language sql immutable as $$ select timestamptz '2027-04-01 06:00:00+00' $$;

-- ¿Esta iglesia está sin plan? (plan efectivo gratis, y es de la versión 3 o ya pasó el 31 de marzo)
create or replace function public.wf_sin_plan(p_plan text, p_version int)
returns boolean language sql stable as $$
  select coalesce(p_plan, 'gratis') = 'gratis' and (coalesce(p_version, 1) >= 3 or now() >= public.wf_fin_gratis())
$$;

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
    else case when p_version >= 3
      -- Sin plan (versión 3): solo modo práctica.
      then jsonb_build_object('miembros', 3, 'canciones', 20, 'ministerios', 1,
        'asistente', 5, 'modo_musico', false, 'plantillas', false, 'dias_en_vivo', 0, 'sin_plan', true)
      else jsonb_build_object('miembros', 3, 'canciones', 20, 'ministerios', 1,
        'asistente', 5, 'modo_musico', false, 'plantillas', false, 'dias_en_vivo', 2)
    end
  end end
$$;

-- Después del 31 de marzo, el Gratis de las versiones 1 y 2 se cuenta como "sin plan" (límites de la versión 3).
create or replace function public.wf_limites_iglesia(p_iglesia uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.wf_limites_plan(p.plan, case when public.wf_sin_plan(p.plan, i.planes_version) then 3 else i.planes_version end)
  from public.iglesias i cross join lateral (select public.wf_plan_efectivo(i.id) as plan) p
  where i.id = p_iglesia
$$;
revoke execute on function public.wf_limites_iglesia(uuid) from public, anon;

-- Iglesias nuevas: versión 3.
alter table public.iglesias alter column planes_version set default 3;

-- mi_plan: igual que antes + sin_plan y gratis_hasta (para los avisos de la app).
create or replace function public.mi_plan()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare v_ig uuid := public.mi_iglesia_id(); v_plan text; r public.iglesias; v_lim jsonb; v_sin boolean;
begin
  if v_ig is null then return null; end if;
  select * into r from public.iglesias where id = v_ig;
  v_plan := public.wf_plan_efectivo(v_ig);
  v_lim := public.wf_limites_iglesia(v_ig);
  v_sin := public.wf_sin_plan(v_plan, r.planes_version);
  return jsonb_build_object(
    'iglesia_id', v_ig,
    'plan', v_plan,
    'version', coalesce(r.planes_version, 1),
    'sin_plan', v_sin,
    'gratis_hasta', case when coalesce(v_plan, 'gratis') = 'gratis' and not v_sin then public.wf_fin_gratis() end,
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
end $function$;

-- Lista para los correos del fin del Gratis (función aviso-fin-gratis): iglesias activas en Gratis de las versiones 1 y 2,
-- sin suscripción viva, con el correo del admin activo más antiguo. Solo el servidor (service role) la usa.
create or replace function public.iglesias_fin_gratis()
returns table (iglesia_id uuid, email text) language sql stable security definer set search_path = public as $$
  select i.id, (select u.email from public.usuarios u where u.iglesia_id = i.id and u.rol = 'admin' and u.estado = 'activo'
                order by u.created_at limit 1)
  from public.iglesias i
  where coalesce(i.planes_version, 1) < 3
    and coalesce(i.activa, true)
    and public.wf_plan_efectivo(i.id) = 'gratis'
    and not (i.paddle_suscripcion_id is not null and coalesce(i.pago_estado, '') in ('active', 'trialing', 'past_due', 'cancela_al_final'))
$$;
revoke execute on function public.iglesias_fin_gratis() from public, anon, authenticated;
