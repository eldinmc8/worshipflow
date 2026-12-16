-- Venta en mesa (Eldin, 2026-12-16). Ver 20261216000200_finanzas_ventas.sql.
-- Además de "Cada hermano vende" (modo 'hermanos'), una venta puede ser "en mesa" (modo 'mesa'): todo se vende
-- ahí y cobra una sola hermana (el encargado de la venta). Lleva productos con precio (productos jsonb
-- [{id, nombre, precio}]) y lo vendido se va sumando con botones (vendido jsonb {id_producto: cantidad}).
-- Al cerrar la mesa se anota cuánto dinero hay de verdad, quién lo recibe firma, y entra como ingreso a la caja
-- del grupo (y lo gastado en ingredientes, si se anota, como gasto).

alter table public.finanzas_ventas
  add column if not exists modo text not null default 'hermanos',
  add column if not exists productos jsonb not null default '[]'::jsonb,
  add column if not exists vendido jsonb not null default '{}'::jsonb,
  add column if not exists cierre jsonb;
alter table public.finanzas_ventas drop constraint if exists finanzas_ventas_modo_check;
alter table public.finanzas_ventas add constraint finanzas_ventas_modo_check check (modo in ('hermanos', 'mesa'));
alter table public.finanzas_ventas drop constraint if exists finanzas_ventas_productos_check;
alter table public.finanzas_ventas add constraint finanzas_ventas_productos_check
  check (jsonb_typeof(productos) = 'array' and jsonb_array_length(productos) <= 40 and jsonb_typeof(vendido) = 'object');

alter table public.finanzas_entregas drop constraint if exists finanzas_entregas_tipo_check;
alter table public.finanzas_entregas add constraint finanzas_entregas_tipo_check check (tipo in ('hermano', 'tesorero', 'mesa'));

-- Lo vendido y el cierre solo cambian con las funciones de abajo (ni el líder lo toca a mano).
create or replace function public.wf_venta_mesa_protegida() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_setting('wf.mesa_rpc', true) = '1' then return new; end if;
  if new.vendido is distinct from old.vendido or new.cierre is distinct from old.cierre or new.modo is distinct from old.modo then
    raise exception 'Lo vendido en la mesa no se cambia a mano';
  end if;
  return new;
end $$;
drop trigger if exists wf_venta_mesa_protegida on public.finanzas_ventas;
create trigger wf_venta_mesa_protegida before update on public.finanzas_ventas
  for each row execute function public.wf_venta_mesa_protegida();

-- Un toque en un producto (+1) o en el menos (−1). Lo usa quien cobra (encargado) o el líder.
create or replace function public.finanzas_mesa_sumar(p_venta uuid, p_producto text, p_cuanto int default 1)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v public.finanzas_ventas;
begin
  if not public.wf_veo_venta(p_venta) then perform public.wf_sin_permiso('cobrar en esta mesa'); end if;
  select * into v from public.finanzas_ventas where id = p_venta for update;
  if v.modo <> 'mesa' then raise exception 'Esta venta no es de mesa'; end if;
  if v.estado <> 'abierta' then raise exception 'Esta mesa ya se cerró'; end if;
  if not exists (select 1 from jsonb_array_elements(v.productos) p where p->>'id' = p_producto) then raise exception 'Ese producto no está en la mesa'; end if;
  if p_cuanto is null or abs(p_cuanto) > 100 then raise exception 'Cantidad no válida'; end if;
  perform set_config('wf.mesa_rpc', '1', true);
  update public.finanzas_ventas
     set vendido = vendido || jsonb_build_object(p_producto, greatest(0, coalesce((vendido->>p_producto)::int, 0) + p_cuanto))
   where id = p_venta returning vendido into v.vendido;
  perform set_config('wf.mesa_rpc', '', true);
  return v.vendido;
end $$;

-- Cerrar la mesa: lo vendido según los botones, lo contado de verdad y la firma de quien recibe el dinero.
create or replace function public.finanzas_cerrar_mesa(p_venta uuid, p_contado numeric, p_recibe text, p_firma text,
  p_gasto numeric default 0, p_nota text default '')
returns public.finanzas_entregas
language plpgsql security definer set search_path = public as $$
declare
  v public.finanzas_ventas;
  v_vendido numeric := 0;
  v_yo text;
  v_mov uuid;
  e public.finanzas_entregas;
begin
  if not public.wf_veo_venta(p_venta) then perform public.wf_sin_permiso('cerrar esta mesa'); end if;
  select * into v from public.finanzas_ventas where id = p_venta for update;
  if v.modo <> 'mesa' then raise exception 'Esta venta no es de mesa'; end if;
  if v.estado <> 'abierta' then raise exception 'Esta mesa ya se cerró'; end if;
  if coalesce(p_contado, 0) <= 0 then raise exception 'Escribe cuánto dinero hay'; end if;
  if coalesce(p_gasto, 0) < 0 then raise exception 'El gasto no puede ser negativo'; end if;
  if char_length(btrim(coalesce(p_recibe, ''))) = 0 then raise exception 'Escribe quién recibe el dinero'; end if;
  if coalesce(p_firma, '') = '' then raise exception 'Falta la firma de quien recibe'; end if;
  select coalesce(sum(coalesce((v.vendido->>(p->>'id'))::numeric, 0) * coalesce((p->>'precio')::numeric, 0)), 0)
    into v_vendido from jsonb_array_elements(v.productos) p;
  select nombre into v_yo from public.usuarios where id = auth.uid();

  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
  values (v.iglesia_id, v.caja_id, 'ingreso', round(p_contado, 2), left(v.nombre, 60),
    left('Venta en mesa · cobró ' || coalesce(v_yo, '') || ' · recibió ' || btrim(p_recibe), 300), auth.uid())
  returning id into v_mov;
  if coalesce(p_gasto, 0) > 0 then
    insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
    values (v.iglesia_id, v.caja_id, 'gasto', round(p_gasto, 2), 'Ingredientes', left('Para ' || v.nombre, 300), auth.uid());
  end if;

  insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, caja_id, monto, de_nombre, para_nombre, firmo, firma, nota, movimiento_id)
  values (v.iglesia_id, 'mesa', v.id, v.caja_id, round(p_contado, 2), coalesce(v_yo, ''), left(btrim(p_recibe), 80),
    left(btrim(p_recibe), 80), p_firma, left(coalesce(p_nota, ''), 300), v_mov)
  returning * into e;

  perform set_config('wf.mesa_rpc', '1', true);
  update public.finanzas_ventas set estado = 'cerrada',
    cierre = jsonb_build_object('vendido', round(v_vendido, 2), 'contado', round(p_contado, 2), 'gasto', round(coalesce(p_gasto, 0), 2),
      'entrega_id', e.id, 'cerrado_en', now(), 'cerro', coalesce(v_yo, ''))
   where id = p_venta;
  perform set_config('wf.mesa_rpc', '', true);
  return e;
end $$;

revoke execute on function public.finanzas_mesa_sumar(uuid, text, int), public.finanzas_cerrar_mesa(uuid, numeric, text, text, numeric, text) from public, anon;
grant execute on function public.finanzas_mesa_sumar(uuid, text, int), public.finanzas_cerrar_mesa(uuid, numeric, text, text, numeric, text) to authenticated;
