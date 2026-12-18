-- Sacar dinero de una caja para invertir en una venta: solo quien maneja esa caja (quien ve todas las
-- finanzas, o el líder del grupo dueño de la caja). Antes cualquiera que viera la venta podía anotar un
-- gasto en la Caja general con solo la firma del que entrega (Eldin, 2026-12-18).
create or replace function public.finanzas_inversion_recibir(p_venta uuid, p_monto numeric, p_caja uuid, p_de text,
  p_firma text, p_firma2 text, p_nota text default '')
returns public.finanzas_entregas
language plpgsql security definer set search_path = public as $$
declare
  v public.finanzas_ventas;
  v_yo text;
  v_caja_nombre text;
  v_mov uuid;
  e public.finanzas_entregas;
begin
  if not public.wf_veo_venta(p_venta) then perform public.wf_sin_permiso('recibir dinero para esta venta'); end if;
  select * into v from public.finanzas_ventas where id = p_venta;
  if coalesce(p_monto, 0) <= 0 then raise exception 'Escribe cuánto te dan para invertir'; end if;
  if char_length(btrim(coalesce(p_de, ''))) = 0 then raise exception 'Escribe quién te entrega el dinero'; end if;
  if coalesce(p_firma, '') = '' then raise exception 'Falta la firma de quien entrega'; end if;
  if coalesce(p_firma2, '') = '' then raise exception 'Falta la firma de quien recibe'; end if;
  if p_caja is not null and not public.wf_lidero_caja(p_caja) then
    raise exception 'Solo el tesorero o el líder de esa caja puede sacar dinero de ella. Pídele que lo anote, o elige "Lo pone un hermano".';
  end if;
  if p_caja is not null then
    select nombre into v_caja_nombre from public.finanzas_cajas where id = p_caja and iglesia_id = v.iglesia_id and not archivada;
    if not found then raise exception 'Esa caja no existe'; end if;
  end if;
  -- Recibe la encargada de la venta, aunque lo anote el tesorero desde su teléfono.
  select coalesce((select u.nombre from public.usuarios u where u.id = v.encargado_id), (select u.nombre from public.usuarios u where u.id = auth.uid()))
    into v_yo;
  if p_caja is not null then
    insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
    values (v.iglesia_id, p_caja, 'gasto', round(p_monto, 2), 'Inversión',
      left('Para ' || v.nombre || ' · entregó ' || btrim(p_de) || ' · recibió ' || coalesce(v_yo, ''), 300), auth.uid())
    returning id into v_mov;
  end if;
  insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, caja_id, origen_caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota, movimiento_id)
  values (v.iglesia_id, 'inversion', v.id, v.caja_id, p_caja, round(p_monto, 2), left(btrim(p_de), 80), coalesce(v_yo, ''),
    left(btrim(p_de), 80), p_firma, p_firma2, left(coalesce(p_nota, ''), 300), v_mov)
  returning * into e;
  return e;
end $$;

-- La lista de cajas ahora dice de cuáles puede sacar quien pregunta.
drop function if exists public.finanzas_cajas_nombres();
create function public.finanzas_cajas_nombres() returns table (id uuid, nombre text, puedo_sacar boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.nombre, public.wf_lidero_caja(c.id) from public.finanzas_cajas c
   where c.iglesia_id = public.mi_iglesia_id() and not c.archivada and c.tipo <> 'ayuda'
     and (public.wf_veo_finanzas() or exists (select 1 from public.finanzas_ventas v where v.iglesia_id = c.iglesia_id and public.wf_veo_venta(v.id)))
   order by c.nombre
$$;
revoke execute on function public.finanzas_cajas_nombres() from public, anon;
grant execute on function public.finanzas_cajas_nombres() to authenticated;
