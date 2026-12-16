-- Reto de diciembre: vista previa para el super admin (Eldin, 2026-12-16: "ponla en mi iglesia, quiero ver cómo funciona").
-- Su iglesia no entra al reto (fundadora con plan Iglesia); así ve la barra y el paso a paso con sus números reales,
-- pero la función nunca le pone el beneficio. Todo lo demás igual que 20261216000500_reto_diciembre.sql.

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
  v_vista_previa boolean := false;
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
      -- El super admin (Eldin) ve el reto en su iglesia como vista previa: se calcula igual, pero nunca se otorga.
      if not public.soy_super_admin() then return jsonb_build_object('elegible', false); end if;
      v_vista_previa := true;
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

  if not v_ganado and not v_vista_previa and v_abierto and v_canciones > 0 and v_musicos >= 5 and v_grupos > 0 and v_dom_culto is not null and v_dom_vivo is not null then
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
    'vista_previa', v_vista_previa,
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
