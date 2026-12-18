-- Gasto pagado con lo que entró de la venta (Eldin, 2026-12-18: "¿no es mucho trámite?").
-- Un gasto de la venta se puede anotar sin haber pedido dinero para invertir: sale directo de la caja de la venta
-- (gasto "Gastos de la venta"). Si hay dinero de inversión, se elige con cuál se pagó.
alter table public.finanzas_venta_gastos add column if not exists de_la_venta boolean not null default false;
alter table public.finanzas_venta_gastos add column if not exists movimiento_id uuid references public.finanzas_movimientos(id) on delete restrict;

-- Ahora todos los gastos se anotan con la función (para poder mover la caja).
drop policy if exists finanzas_venta_gastos_crear on public.finanzas_venta_gastos;

create or replace function public.wf_inversion_en_manos(p_venta uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select sum(monto) from public.finanzas_entregas where venta_id = p_venta and tipo = 'inversion' and anulada_en is null), 0)
       - coalesce((select sum(monto) from public.finanzas_venta_gastos where venta_id = p_venta and anulado_en is null and not de_la_venta), 0)
       - coalesce((select sum(monto) from public.finanzas_entregas where venta_id = p_venta and tipo = 'devolucion' and anulada_en is null), 0)
$$;

create or replace function public.finanzas_anotar_gasto_venta(p_venta uuid, p_descripcion text, p_monto numeric,
  p_recibo_path text default null, p_de_la_venta boolean default false)
returns public.finanzas_venta_gastos
language plpgsql security definer set search_path = public as $$
declare
  v public.finanzas_ventas;
  v_yo text;
  v_mov uuid;
  g public.finanzas_venta_gastos;
begin
  if not public.wf_veo_venta(p_venta) then perform public.wf_sin_permiso('anotar gastos de esta venta'); end if;
  select * into v from public.finanzas_ventas where id = p_venta for update;
  if char_length(btrim(coalesce(p_descripcion, ''))) = 0 then raise exception 'Escribe qué se compró'; end if;
  if coalesce(p_monto, 0) <= 0 then raise exception 'Escribe cuánto costó'; end if;
  if p_recibo_path is not null and p_recibo_path not like v.iglesia_id::text || '/ventas/' || v.id::text || '/%' then
    raise exception 'La foto no es de esta venta';
  end if;
  if not coalesce(p_de_la_venta, false) and round(p_monto, 2) > public.wf_inversion_en_manos(p_venta) then
    raise exception 'Del dinero para invertir solo quedan %. Elige "De lo que entró de la venta".', public.wf_inversion_en_manos(p_venta);
  end if;
  if coalesce(p_de_la_venta, false) then
    select nombre into v_yo from public.usuarios where id = auth.uid();
    insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por, recibo_path)
    values (v.iglesia_id, v.caja_id, 'gasto', round(p_monto, 2), 'Gastos de la venta',
      left(v.nombre || ' · ' || btrim(p_descripcion) || ' · anotó ' || coalesce(v_yo, ''), 300), auth.uid(), p_recibo_path)
    returning id into v_mov;
  end if;
  insert into public.finanzas_venta_gastos (iglesia_id, venta_id, descripcion, monto, recibo_path, creado_por, de_la_venta, movimiento_id)
  values (v.iglesia_id, v.id, left(btrim(p_descripcion), 120), round(p_monto, 2), p_recibo_path, auth.uid(), coalesce(p_de_la_venta, false), v_mov)
  returning * into g;
  return g;
end $$;

-- Anular un gasto: si salió de la caja de la venta, también se anula ese movimiento.
create or replace function public.finanzas_anular_gasto_venta(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare g public.finanzas_venta_gastos; v_caja uuid;
begin
  select * into g from public.finanzas_venta_gastos where id = p_id and iglesia_id = public.mi_iglesia_id();
  if not found then perform public.wf_sin_permiso('anular este gasto'); end if;
  select caja_id into v_caja from public.finanzas_ventas where id = g.venta_id;
  if not (public.wf_lidero_caja(v_caja) or (g.creado_por = auth.uid() and public.wf_veo_venta(g.venta_id))) then
    perform public.wf_sin_permiso('anular este gasto');
  end if;
  if char_length(btrim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribe por qué se anula'; end if;
  if g.anulado_en is not null then raise exception 'Ese gasto ya está anulado'; end if;
  update public.finanzas_venta_gastos set anulado_en = now(), anulado_por = auth.uid(), motivo_anulacion = left(btrim(p_motivo), 200) where id = p_id;
  if g.movimiento_id is not null then
    update public.finanzas_movimientos set anulado_en = now(), anulado_por = auth.uid(), motivo_anulacion = left(btrim(p_motivo), 200)
     where id = g.movimiento_id and anulado_en is null;
  end if;
end $$;

revoke execute on function public.finanzas_anotar_gasto_venta(uuid, text, numeric, text, boolean) from public, anon;
grant execute on function public.finanzas_anotar_gasto_venta(uuid, text, numeric, text, boolean) to authenticated;
