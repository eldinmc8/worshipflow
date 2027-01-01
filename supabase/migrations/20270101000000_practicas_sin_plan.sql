-- Dos transmisiones de prueba para las iglesias sin plan (Eldin, 2027-01-01: "darles a las personas dos transmisiones
-- nada más en modo práctica para que puedan probar, a la tercera pues ya les pide seleccionar un método de pago").
--
-- Una iglesia sin plan (wf_sin_plan: las nuevas de la versión 3, y las de Gratis después del 31-mar-2027) transmite
-- siempre en modo práctica (trigger wf_practica_en_vivo). Aquí solo se cuentan esas transmisiones de práctica; la app
-- pregunta antes de empezar y, sin transmisiones libres, abre "Tu plan" en vez de transmitir.
-- Una transmisión cuenta cuando de verdad se usó: 5 cambios de diapositiva o más, o 2 minutos o más entre que empezó y
-- el último cambio. Abrir la consola y cerrarla, o cambiar de evento a media transmisión sin usarlo, no cuenta.
-- No cambia ninguna tabla ni ninguna regla existente.

create or replace function public.wf_practicas(p_iglesia uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'limite', 2,
    'usadas', count(*),
    'quedan', greatest(2 - count(*), 0)
  )
  from public.transmisiones t
  where t.iglesia_id = p_iglesia
    and t.practica
    and (coalesce(t.cambios, 0) >= 5
         or coalesce(t.ultima_actividad, t.inicio) - t.inicio >= interval '2 minutes')
$$;
revoke execute on function public.wf_practicas(uuid) from public, anon, authenticated;

create or replace function public.mis_practicas()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select public.wf_practicas(public.mi_iglesia_id())
$$;
revoke execute on function public.mis_practicas() from public, anon;
grant execute on function public.mis_practicas() to authenticated;
