-- Dos firmas en cada entrega de dinero (Eldin, 2026-12-17): firma quien entrega Y quien recibe.
-- firma2 es "la otra firma": en 'hermano', firma = el hermano (entrega) y firma2 = quien recibe;
-- en 'tesorero' y 'mesa', firma = quien recibe y firma2 = quien entrega. Las entregas viejas quedan con una sola.
alter table public.finanzas_entregas add column if not exists firma2 text check (char_length(firma2) <= 200000);

drop function if exists public.finanzas_recibir_de_hermano(uuid, uuid, numeric, text, text);
drop function if exists public.finanzas_entregar_tesorero(uuid, uuid, numeric, text, text, text);
drop function if exists public.finanzas_cerrar_mesa(uuid, numeric, text, text, numeric, text);

create or replace function public.finanzas_recibir_de_hermano(p_venta uuid, p_hermano uuid, p_monto numeric, p_firma text, p_nota text default '', p_firma2 text default null)
returns public.finanzas_entregas
language plpgsql security definer set search_path = public as $$
declare
  v public.finanzas_ventas;
  h public.finanzas_venta_hermanos;
  v_yo text;
  v_mov uuid;
  e public.finanzas_entregas;
begin
  if not public.wf_veo_venta(p_venta) then perform public.wf_sin_permiso('recibir dinero de esta venta'); end if;
  select * into v from public.finanzas_ventas where id = p_venta;
  if v.estado <> 'abierta' then raise exception 'Esta venta ya está cerrada'; end if;
  select * into h from public.finanzas_venta_hermanos where id = p_hermano and venta_id = p_venta;
  if not found then raise exception 'Ese hermano no está en esta venta'; end if;
  if coalesce(p_monto, 0) <= 0 then raise exception 'Escribe cuánto entregó'; end if;
  if coalesce(p_firma, '') = '' then raise exception 'Falta la firma de quien entrega'; end if;
  if coalesce(p_firma2, '') = '' then raise exception 'Falta la firma de quien recibe'; end if;
  select nombre into v_yo from public.usuarios where id = auth.uid();
  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
  values (v.iglesia_id, v.caja_id, 'ingreso', round(p_monto, 2), left(v.nombre, 60),
    left('Entregó ' || h.nombre || ' · recibió ' || coalesce(v_yo, ''), 300), auth.uid())
  returning id into v_mov;
  insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, hermano_id, caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota, movimiento_id)
  values (v.iglesia_id, 'hermano', v.id, h.id, v.caja_id, round(p_monto, 2), h.nombre, coalesce(v_yo, ''), h.nombre, p_firma, p_firma2, left(coalesce(p_nota, ''), 300), v_mov)
  returning * into e;
  return e;
end $$;

create or replace function public.finanzas_entregar_tesorero(p_caja uuid, p_venta uuid, p_monto numeric, p_recibe text, p_firma text, p_nota text default '', p_firma2 text default null)
returns public.finanzas_entregas
language plpgsql security definer set search_path = public as $$
declare
  v_caja uuid := p_caja;
  v_yo text;
  e public.finanzas_entregas;
begin
  if p_venta is not null then
    if not public.wf_veo_venta(p_venta) then perform public.wf_sin_permiso('entregar el dinero de esta venta'); end if;
    select caja_id into v_caja from public.finanzas_ventas where id = p_venta;
  elsif v_caja is null or not public.wf_lidero_caja(v_caja) then
    perform public.wf_sin_permiso('entregar el dinero de esta caja');
  end if;
  if coalesce(p_monto, 0) <= 0 then raise exception 'Escribe cuánto entregas'; end if;
  if char_length(btrim(coalesce(p_recibe, ''))) = 0 then raise exception 'Escribe quién recibe'; end if;
  if coalesce(p_firma, '') = '' then raise exception 'Falta la firma de quien recibe'; end if;
  if coalesce(p_firma2, '') = '' then raise exception 'Falta la firma de quien entrega'; end if;
  select nombre into v_yo from public.usuarios where id = auth.uid();
  insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota)
  values (public.mi_iglesia_id(), 'tesorero', p_venta, v_caja, round(p_monto, 2), coalesce(v_yo, ''), left(btrim(p_recibe), 80), left(btrim(p_recibe), 80), p_firma, p_firma2, left(coalesce(p_nota, ''), 300))
  returning * into e;
  return e;
end $$;

create or replace function public.finanzas_cerrar_mesa(p_venta uuid, p_contado numeric, p_recibe text, p_firma text,
  p_gasto numeric default 0, p_nota text default '', p_firma2 text default null)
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
  if coalesce(p_firma2, '') = '' then raise exception 'Falta la firma de quien entrega'; end if;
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

  insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota, movimiento_id)
  values (v.iglesia_id, 'mesa', v.id, v.caja_id, round(p_contado, 2), coalesce(v_yo, ''), left(btrim(p_recibe), 80),
    left(btrim(p_recibe), 80), p_firma, p_firma2, left(coalesce(p_nota, ''), 300), v_mov)
  returning * into e;

  perform set_config('wf.mesa_rpc', '1', true);
  update public.finanzas_ventas set estado = 'cerrada',
    cierre = jsonb_build_object('vendido', round(v_vendido, 2), 'contado', round(p_contado, 2), 'gasto', round(coalesce(p_gasto, 0), 2),
      'entrega_id', e.id, 'cerrado_en', now(), 'cerro', coalesce(v_yo, ''))
   where id = p_venta;
  perform set_config('wf.mesa_rpc', '', true);
  return e;
end $$;

revoke execute on function public.finanzas_recibir_de_hermano(uuid, uuid, numeric, text, text, text),
  public.finanzas_entregar_tesorero(uuid, uuid, numeric, text, text, text, text),
  public.finanzas_cerrar_mesa(uuid, numeric, text, text, numeric, text, text) from public, anon;
grant execute on function public.finanzas_recibir_de_hermano(uuid, uuid, numeric, text, text, text),
  public.finanzas_entregar_tesorero(uuid, uuid, numeric, text, text, text, text),
  public.finanzas_cerrar_mesa(uuid, numeric, text, text, numeric, text, text) to authenticated;
