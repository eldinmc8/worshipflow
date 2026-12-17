-- Finanzas: al cambiar el precio de un producto (Eldin, 2026-12-17) los pedidos sin pagar toman el precio
-- nuevo, pero un pedido ya pagado se queda con lo que se cobró. Antes cualquier cambio a un pedido pagado
-- (por ejemplo marcarlo entregado) volvía a calcular su total con el precio de ese momento.
create or replace function public.wf_pedido_revisar() returns trigger
language plpgsql security definer set search_path = public as $$
declare v public.finanzas_ventas;
begin
  select * into v from public.finanzas_ventas where id = new.venta_id;
  if v.modo <> 'pedidos' then raise exception 'Esta venta no es por pedidos'; end if;
  if tg_op = 'INSERT' and v.estado <> 'abierta' then raise exception 'Esta venta ya está cerrada'; end if;
  if tg_op = 'UPDATE' then
    if new.venta_id <> old.venta_id or new.iglesia_id <> old.iglesia_id then raise exception 'No se cambia de venta'; end if;
    if old.pagado_en is not null and new.lineas is distinct from old.lineas then raise exception 'Un pedido pagado ya no cambia'; end if;
    if old.pagado_en is not null and (new.pagado_en is null or new.cobro_id is distinct from old.cobro_id) and not public.wf_lidero_caja(v.caja_id) then
      raise exception 'Solo el líder del grupo puede quitar un pago';
    end if;
    if new.anulado_en is not null and old.anulado_en is null and new.pagado_en is not null then raise exception 'Un pedido pagado no se anula'; end if;
  end if;
  if new.cobro_id is not null and not exists (select 1 from public.finanzas_venta_hermanos h where h.id = new.cobro_id and h.venta_id = new.venta_id) then
    raise exception 'Quien cobró no está en esta venta';
  end if;
  if new.entrega_id is not null and not exists (select 1 from public.finanzas_venta_hermanos h where h.id = new.entrega_id and h.venta_id = new.venta_id) then
    raise exception 'Quien entrega no está en esta venta';
  end if;
  if exists (select 1 from jsonb_each_text(new.lineas) l where l.value !~ '^\d{1,4}$'
             or not exists (select 1 from jsonb_array_elements(v.productos) p where p->>'id' = l.key)) then
    raise exception 'Revisa los productos del pedido';
  end if;
  -- Pagado (y sigue pagado): el total no cambia.
  if tg_op = 'UPDATE' and old.pagado_en is not null and new.pagado_en is not null then
    new.total := old.total;
    return new;
  end if;
  select coalesce(sum((l.value)::int * (p->>'precio')::numeric), 0) into new.total
    from jsonb_each_text(new.lineas) l join jsonb_array_elements(v.productos) p on p->>'id' = l.key;
  return new;
end $$;
