-- Prueba de 14 días sin tarjeta y ayuda para el primer culto (Eldin, 2026-12-07).
-- - Las iglesias NUEVAS las crea crear-iglesia con plan 'iglesia', plan_vence = +14 días, en_prueba = true y
--   prueba_usada = true (ya no se ofrece el mes con tarjeta). Al vencer, wf_plan_efectivo da 'gratis' sin borrar nada.
-- - mi_plan() suma 'prueba_terminada' para avisar en la app que terminó la prueba (no que venció un plan pagado).
-- - iglesias.ayuda_enviada_en: el correo "¿Te ayudo con tu primer culto?" (función ayuda-primer-culto) sale una sola
--   vez, al día 3, a las iglesias que todavía no han proyectado. Lo dispara un cron diario.

alter table public.iglesias add column if not exists ayuda_enviada_en timestamptz;

create or replace function public.mi_plan()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_ig uuid := public.mi_iglesia_id(); v_plan text; r public.iglesias;
begin
  if v_ig is null then return null; end if;
  select * into r from public.iglesias where id = v_ig;
  v_plan := public.wf_plan_efectivo(v_ig);
  return jsonb_build_object(
    'iglesia_id', v_ig,
    'plan', v_plan,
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
      and not (r.plan = 'iglesia' and r.plan_vence is null),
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
    'limites', public.wf_limites_plan(v_plan) || jsonb_build_object('asistente', public.wf_limite_asistente(v_ig)),
    'uso', jsonb_build_object(
      'miembros', (select count(*) from public.usuarios where iglesia_id = v_ig and estado = 'activo'),
      'canciones', (select count(*) from public.canciones where iglesia_id = v_ig),
      'ministerios', (select count(*) from public.ministerios where iglesia_id = v_ig)
    )
  );
end $$;
revoke execute on function public.mi_plan() from public, anon;
grant execute on function public.mi_plan() to authenticated;

-- Cron diario, 16:00 UTC (10 a. m. en Guatemala).
do $$ begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then return; end if;
  perform cron.unschedule('ayuda-primer-culto') where exists (select 1 from cron.job where jobname = 'ayuda-primer-culto');
  perform cron.schedule('ayuda-primer-culto', '0 16 * * *', $cron$
    select net.http_post(
      url := 'https://oczqykwfdyfslsebinrl.supabase.co/functions/v1/ayuda-primer-culto',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-bienvenida-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'bienvenida_secret')),
      body := '{"enviar": true}'::jsonb,
      timeout_milliseconds := 60000
    );
  $cron$);
end $$;
