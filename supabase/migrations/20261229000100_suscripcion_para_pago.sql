-- Doble suscripción (Eldin, 2026-12-29). La página de pago (sin sesión) pregunta si la iglesia ya tiene una suscripción
-- viva con Paddle, para no abrir un segundo pago (Bethesda pagó dos veces en noviembre). Solo devuelve sí o no.
-- Cuenta como viva: activa, en prueba o cancelada al final del periodo mientras no vence, y con el pago atrasado
-- (eso se arregla en Tu plan, no con otra suscripción).
create or replace function public.suscripcion_para_pago(p_iglesia uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.iglesias i
    where i.id = p_iglesia
      and i.paddle_suscripcion_id is not null
      and (
        i.pago_estado = 'past_due'
        or (i.pago_estado in ('active', 'trialing', 'cancela_al_final') and (i.plan_vence is null or i.plan_vence >= now()))
      )
  );
$$;

revoke all on function public.suscripcion_para_pago(uuid) from public;
grant execute on function public.suscripcion_para_pago(uuid) to anon, authenticated;
