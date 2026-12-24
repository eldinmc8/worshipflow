-- Finanzas sin huecos (Eldin, 2026-12-23: "que no falte ningún flujo de entrega de dinero").
-- Ver src/lib/finanzas.js, src/components/FinanzasEntregas.jsx y las migraciones 20261216* a 20261218*.
--
--  1) Entregar al tesorero en cualquier circunstancia: en la mano, por el banco (con foto o número de la boleta),
--     o cuando no está (confirma él desde su teléfono). El diezmo de la venta puede ir incluido en la misma entrega.
--  2) No se entrega más de lo que hay, y anular algo anula TODO lo que venía con eso (las dos cajas, el cierre).
--  3) Volver a abrir una mesa quita el cierre anterior (antes, al cerrarla otra vez, el dinero se contaba dos veces).
--  4) Dinero que llega tarde: se recibe aunque la venta ya esté cerrada, y la encargada no pierde la pestaña.
--  5) Pasar dinero de una caja a otra; devolverle a la caja que prestó para la venta; darle dinero a una persona con su
--     firma; y anotar quién se lleva la ofrenda ya contada.
--  6) La encargada también puede cerrar su venta y pasar el diezmo (solo el que toca).
--  7) Una venta puede no dar diezmo ("Esta venta no da diezmo", lo decide quien maneja la caja), y al activar el diezmo
--     se elige si cuentan las ventas que ya terminaron. Antes esas ventas se quedaban en "Falta entregar" para siempre.
--  8) Lo que se recibe de noche queda con la fecha de ese día en la iglesia (salía con la del día siguiente).
-- Los avisos van a la campanita (notificaciones), escritos aquí mismo: nadie los puede mandar a mano.
-- La app pregunta finanzas_estado().version: mientras sea menor que 2, sigue funcionando como antes.
-- Se puede correr más de una vez sin problema.

-- ---------- Columnas nuevas ----------
alter table public.finanzas_entregas drop constraint if exists finanzas_entregas_tipo_check;
alter table public.finanzas_entregas add constraint finanzas_entregas_tipo_check
  check (tipo in ('hermano', 'tesorero', 'mesa', 'inversion', 'devolucion', 'reembolso', 'diezmo', 'traspaso', 'salida'));
-- La firma de quien recibe puede faltar: por el banco no firma nadie más, y quien no está firma después desde su teléfono.
alter table public.finanzas_entregas alter column firma drop not null;
-- mano | banco (depósito o transferencia) | cuentas (solo de cuentas: ese dinero ya lo tenía el tesorero)
alter table public.finanzas_entregas add column if not exists forma text not null default 'mano';
alter table public.finanzas_entregas drop constraint if exists finanzas_entregas_forma_check;
alter table public.finanzas_entregas add constraint finanzas_entregas_forma_check check (forma in ('mano', 'banco', 'cuentas'));
alter table public.finanzas_entregas add column if not exists comprobante_path text;
alter table public.finanzas_entregas drop constraint if exists finanzas_entregas_comprobante_check;
alter table public.finanzas_entregas add constraint finanzas_entregas_comprobante_check check (char_length(comprobante_path) <= 300);
-- Cuánto de una entrega al tesorero es el diezmo de la venta (va incluido en monto).
alter table public.finanzas_entregas add column if not exists diezmo numeric(14,2) not null default 0;
alter table public.finanzas_entregas drop constraint if exists finanzas_entregas_diezmo_check;
alter table public.finanzas_entregas add constraint finanzas_entregas_diezmo_check check (diezmo >= 0 and diezmo <= monto);
-- Cuánto se entregó de más sobre lo que faltaba: compras que se pagaron con otro dinero, no con el de la venta.
alter table public.finanzas_entregas add column if not exists de_mas numeric(14,2) not null default 0;
-- Quién recibe, si tiene la app; por_confirmar = todavía no dice "sí, lo recibí".
alter table public.finanzas_entregas add column if not exists para_usuario_id uuid references public.usuarios(id) on delete set null;
alter table public.finanzas_entregas add column if not exists por_confirmar boolean not null default false;
alter table public.finanzas_entregas add column if not exists confirmada_en timestamptz;
create index if not exists finanzas_entregas_por_confirmar on public.finanzas_entregas (para_usuario_id) where por_confirmar;

-- Quién se llevó la ofrenda ya contada (tercera firma del conteo).
alter table public.finanzas_conteos add column if not exists lo_lleva text not null default '';
alter table public.finanzas_conteos add column if not exists firma3 text;
alter table public.finanzas_conteos add column if not exists lleva_en timestamptz;
alter table public.finanzas_conteos drop constraint if exists finanzas_conteos_lleva_check;
alter table public.finanzas_conteos add constraint finanzas_conteos_lleva_check check (char_length(lo_lleva) <= 80 and char_length(firma3) <= 200000);

-- Esta venta no da diezmo (la iglesia sí da, pero esta no; o ya había terminado cuando se activó).
alter table public.finanzas_ventas add column if not exists sin_diezmo boolean not null default false;

-- La base cuenta los días en hora de Londres: el domingo a las 7 pm en Guatemala ya era lunes, y el último día del mes, el
-- mes siguiente. Lo que anotan las funciones (sin fecha escrita) usa el día de la iglesia. Lo ya anotado no se toca.
create or replace function public.wf_hoy_iglesia() returns date
language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce((select i.zona_horaria from public.iglesias i where i.id = public.mi_iglesia_id()), 'Etc/GMT+6'))::date
$$;
revoke execute on function public.wf_hoy_iglesia() from public, anon;
grant execute on function public.wf_hoy_iglesia() to authenticated, service_role;
alter table public.finanzas_movimientos alter column fecha set default public.wf_hoy_iglesia();
alter table public.finanzas_conteos alter column fecha set default public.wf_hoy_iglesia();

-- Los cierres de mesa viejos no decían cuál era su gasto de ingredientes (se anotó en el mismo instante): se une.
update public.finanzas_entregas e set movimiento2_id = m.id
  from public.finanzas_movimientos m
 where e.tipo = 'mesa' and e.movimiento2_id is null and m.caja_id = e.caja_id and m.tipo = 'gasto'
   and m.categoria = 'Ingredientes' and m.creado_en = e.creado_en;

-- ---------- Piezas internas (nadie las llama desde la app) ----------
create or replace function public.wf_monto_texto(p_monto numeric) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select c.moneda from public.finanzas_config c where c.iglesia_id = public.mi_iglesia_id()), 'Q')
    || ' ' || to_char(coalesce(p_monto, 0), 'FM999,999,999,990.00')
$$;

create or replace function public.wf_saldo_caja(p_caja uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when m.tipo = 'ingreso' then m.monto else -m.monto end), 0)
    from public.finanzas_movimientos m where m.caja_id = p_caja and m.anulado_en is null
$$;

-- Lo que se sacó del dinero de la mesa para compras antes de contarlo (entraron 300, se contaron 200).
create or replace function public.wf_mesa_sacado(p_venta uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((v.cierre->>'contado')::numeric - (v.cierre->>'hay')::numeric, 0) from public.finanzas_ventas v where v.id = p_venta
$$;

-- El dinero de la venta que hay en la mano, sin descontar compras: lo más que se puede entregar.
-- Un diezmo o una devolución "cuentas" no salió de su mano: ese dinero ya se había entregado. Igual que topePorEntregar.
create or replace function public.wf_venta_tope(p_venta uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when e.tipo in ('hermano', 'mesa') then e.monto
                           when e.tipo = 'tesorero' then -e.monto
                           when e.tipo in ('diezmo', 'reembolso') and e.forma <> 'cuentas' then -e.monto
                           else 0 end), 0) - coalesce(public.wf_mesa_sacado(p_venta), 0)
    from public.finanzas_entregas e where e.venta_id = p_venta and e.anulada_en is null
$$;

-- Lo que falta entregar: eso mismo menos las compras que todavía salen de ahí. Si alguien entregó de más ("de_mas"),
-- es que esas compras se pagaron con otro dinero y ya no se descuentan. Igual que porEntregarAlTesorero en lib/finanzas.js.
create or replace function public.wf_venta_en_manos(p_venta uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select public.wf_venta_tope(p_venta) - greatest(0,
         coalesce((select sum(g.monto) from public.finanzas_venta_gastos g
                    where g.venta_id = p_venta and g.anulado_en is null and g.de_la_venta), 0)
       + coalesce((select (v.cierre->>'gasto')::numeric from public.finanzas_ventas v where v.id = p_venta), 0)
       - coalesce(public.wf_mesa_sacado(p_venta), 0)
       - coalesce((select sum(e.de_mas) from public.finanzas_entregas e
                    where e.venta_id = p_venta and e.anulada_en is null and e.tipo = 'tesorero'), 0))
$$;

-- Una compra que se anota con la venta ya cerrada y el dinero ya entregado no se pagó con ese dinero. Sin esto tapaba lo que
-- llegara después: decía "por entregar 0" con dinero en la mano.
create or replace function public.wf_gasto_tras_entregar() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_manos numeric := public.wf_venta_en_manos(new.venta_id);
begin
  if new.de_la_venta and v_manos < 0 and exists (select 1 from public.finanzas_ventas v where v.id = new.venta_id and v.estado = 'cerrada') then
    update public.finanzas_entregas set de_mas = de_mas + least(new.monto, -v_manos)
     where id = (select e.id from public.finanzas_entregas e where e.venta_id = new.venta_id and e.tipo = 'tesorero' and e.anulada_en is null order by e.numero desc limit 1);
  end if;
  return null;
end $$;
drop trigger if exists wf_gasto_tras_entregar on public.finanzas_venta_gastos;
create trigger wf_gasto_tras_entregar after insert on public.finanzas_venta_gastos
  for each row execute function public.wf_gasto_tras_entregar();

-- Lo mismo para las ventas de antes de este cambio (no toca ningún monto): el diezmo o la devolución que se anotó cuando ya
-- se había entregado todo fue solo de cuentas, y las compras que no salieron de ese dinero ya no se descuentan.
update public.finanzas_entregas e set forma = 'cuentas'
  from (select x.id, sum(x.monto) over (partition by x.venta_id order by x.numero desc) as va from public.finanzas_entregas x
         where x.tipo in ('diezmo', 'reembolso') and x.forma = 'mano' and x.anulada_en is null) s
 where s.id = e.id and s.va <= 0.005 - public.wf_venta_en_manos(e.venta_id);
update public.finanzas_entregas e set de_mas = e.de_mas - public.wf_venta_en_manos(e.venta_id)
  from (select distinct on (x.venta_id) x.id from public.finanzas_entregas x join public.finanzas_ventas v on v.id = x.venta_id
         where x.tipo = 'tesorero' and x.anulada_en is null and v.estado = 'cerrada' order by x.venta_id, x.numero desc) u
 where u.id = e.id and public.wf_venta_en_manos(e.venta_id) < 0 and public.wf_venta_tope(e.venta_id) >= 0;

-- Diezmo que todavía falta pasar de una venta, según lo que eligió la iglesia. Igual que diezmoDeVenta.
create or replace function public.wf_diezmo_que_falta(p_venta uuid) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare
  v public.finanzas_ventas;
  v_modo text; v_pct numeric; v_entro numeric; v_gasto numeric; v_pagado numeric;
begin
  select * into v from public.finanzas_ventas where id = p_venta;
  select c.diezmo_ventas, c.diezmo_pct into v_modo, v_pct from public.finanzas_config c where c.iglesia_id = v.iglesia_id;
  if coalesce(v_modo, 'no') = 'no' or v.sin_diezmo then return 0; end if;
  select greatest(
      coalesce((select sum(e.monto) from public.finanzas_entregas e where e.venta_id = p_venta and e.anulada_en is null and e.tipo in ('hermano', 'mesa')), 0),
      coalesce((select sum(p.total) from public.finanzas_pedidos p where p.venta_id = p_venta and p.anulado_en is null and p.pagado_en is not null), 0))
    into v_entro;
  select coalesce(sum(g.monto), 0) + coalesce((v.cierre->>'gasto')::numeric, 0) into v_gasto
    from public.finanzas_venta_gastos g where g.venta_id = p_venta and g.anulado_en is null;
  select coalesce(sum(case when e.tipo = 'diezmo' then e.monto else e.diezmo end), 0) into v_pagado
    from public.finanzas_entregas e where e.venta_id = p_venta and e.anulada_en is null and e.tipo in ('diezmo', 'tesorero');
  return greatest(0, round(greatest(0, case when v_modo = 'vendido' then v_entro else v_entro - v_gasto end) * v_pct / 100, 2) - v_pagado);
end $$;

-- Aviso a la campanita. Nunca detiene el dinero: si falla, la entrega queda igual.
create or replace function public.wf_avisar_finanzas(p_usuario uuid, p_titulo text, p_cuerpo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_usuario is null or p_usuario = auth.uid() then return; end if;
  insert into public.notificaciones (usuario_id, tipo, titulo, cuerpo, iglesia_id)
  select u.id, 'general', p_titulo, p_cuerpo, u.iglesia_id from public.usuarios u
   where u.id = p_usuario and u.iglesia_id = public.mi_iglesia_id();
exception when others then null;
end $$;

-- Los dos movimientos del diezmo: sale de la caja de la venta y entra a la Caja general.
create or replace function public.wf_mover_diezmo(p_venta uuid, p_monto numeric, p_de text, p_para text,
  out o_general uuid, out o_gasto uuid, out o_ingreso uuid)
language plpgsql security definer set search_path = public as $$
declare v public.finanzas_ventas;
begin
  select * into v from public.finanzas_ventas where id = p_venta;
  select c.id into o_general from public.finanzas_cajas c
   where c.iglesia_id = v.iglesia_id and c.tipo = 'general' and not c.archivada order by c.creado_en limit 1;
  if o_general is null then raise exception 'La iglesia todavía no tiene Caja general'; end if;
  if o_general = v.caja_id then raise exception 'Esta venta ya es de la Caja general'; end if;
  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
  values (v.iglesia_id, v.caja_id, 'gasto', p_monto, 'Diezmo de ventas',
    left('Diezmo de ' || v.nombre || ' · a la Caja general · recibió ' || p_para, 300), auth.uid()) returning id into o_gasto;
  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
  values (v.iglesia_id, o_general, 'ingreso', p_monto, 'Diezmo de ventas',
    left('Diezmo de ' || v.nombre || ' · entregó ' || p_de, 300), auth.uid()) returning id into o_ingreso;
end $$;

-- Anula la entrega con todo lo suyo: sus movimientos y, si era el cierre de una mesa, la mesa vuelve a quedar abierta.
create or replace function public.wf_anular_entrega_completa(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare e public.finanzas_entregas; v_motivo text := left(btrim(p_motivo), 200);
begin
  select * into e from public.finanzas_entregas where id = p_id for update;
  if e.anulada_en is not null then raise exception 'Esa entrega ya está anulada'; end if;
  update public.finanzas_entregas set anulada_en = now(), anulada_por = auth.uid(), motivo_anulacion = v_motivo, por_confirmar = false where id = p_id;
  update public.finanzas_movimientos set anulado_en = now(), anulado_por = auth.uid(), motivo_anulacion = v_motivo
   where id in (e.movimiento_id, e.movimiento2_id) and anulado_en is null;
  if e.tipo = 'mesa' and e.venta_id is not null then
    update public.finanzas_ventas set estado = 'abierta' where id = e.venta_id and estado = 'cerrada' and cierre->>'entrega_id' = e.id::text;
  end if;
end $$;

revoke execute on function public.wf_monto_texto(numeric), public.wf_saldo_caja(uuid), public.wf_mesa_sacado(uuid), public.wf_venta_tope(uuid), public.wf_venta_en_manos(uuid),
  public.wf_diezmo_que_falta(uuid), public.wf_avisar_finanzas(uuid, text, text), public.wf_mover_diezmo(uuid, numeric, text, text),
  public.wf_anular_entrega_completa(uuid, text) from public, anon, authenticated;

-- ---------- Volver a abrir una mesa ----------
-- El cierre anterior (lo contado y los ingredientes) se anula solo; al cerrarla otra vez entra lo correcto una sola vez.
-- Se anulan todos los que sigan vivos: antes de este cambio una mesa podía quedar con dos cierres.
-- Corre después de wf_venta_mesa_protegida (orden alfabético).
create or replace function public.wf_venta_mesa_reabrir() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_motivo text := 'Se volvió a abrir la mesa';
begin
  if old.modo = 'mesa' and old.estado = 'cerrada' and new.estado = 'abierta' then
    update public.finanzas_movimientos m set anulado_en = now(), anulado_por = auth.uid(), motivo_anulacion = v_motivo
      from public.finanzas_entregas e
     where e.venta_id = old.id and e.tipo = 'mesa' and e.anulada_en is null and m.id in (e.movimiento_id, e.movimiento2_id) and m.anulado_en is null;
    update public.finanzas_entregas set anulada_en = now(), anulada_por = auth.uid(), motivo_anulacion = v_motivo
     where venta_id = old.id and tipo = 'mesa' and anulada_en is null;
    new.cierre := null;
  end if;
  if new.sin_diezmo is distinct from old.sin_diezmo and not public.wf_lidero_caja(old.caja_id) then
    raise exception 'Solo quien maneja la caja decide si esta venta da diezmo';
  end if;
  return new;
end $$;
drop trigger if exists wf_venta_mesa_reabrir on public.finanzas_ventas;
create trigger wf_venta_mesa_reabrir before update on public.finanzas_ventas
  for each row execute function public.wf_venta_mesa_reabrir();

-- Cerrar o volver a abrir una venta: el líder, quien la creó o la encargada (antes ella dependía del líder).
-- Una mesa con ventas se cierra contando el dinero (finanzas_cerrar_mesa); aquí solo si no vendió nada.
create or replace function public.finanzas_cerrar_venta(p_venta uuid, p_cerrar boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare v public.finanzas_ventas;
begin
  select * into v from public.finanzas_ventas where id = p_venta and iglesia_id = public.mi_iglesia_id() for update;
  if not found or not public.wf_finanzas_activas()
     or not (public.wf_lidero_caja(v.caja_id) or v.encargado_id = auth.uid() or (v.creado_por = auth.uid() and public.wf_vendo_en_caja(v.caja_id))) then
    perform public.wf_sin_permiso('cerrar esta venta');
  end if;
  if p_cerrar and v.modo = 'mesa' and v.estado = 'abierta'
     and exists (select 1 from jsonb_each_text(v.vendido) x where coalesce(nullif(x.value, '')::numeric, 0) > 0) then
    raise exception 'Esta mesa ya vendió: ciérrala contando el dinero';
  end if;
  update public.finanzas_ventas set estado = case when p_cerrar then 'cerrada' else 'abierta' end where id = p_venta;
end $$;

-- ---------- Recibir de un hermano: también tarde y por el banco ----------
drop function if exists public.finanzas_recibir_de_hermano(uuid, uuid, numeric, text, text, text);
create or replace function public.finanzas_recibir_de_hermano(p_venta uuid, p_hermano uuid, p_monto numeric, p_firma text default null,
  p_nota text default '', p_firma2 text default null, p_forma text default 'mano', p_comprobante text default null)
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
  select * into v from public.finanzas_ventas where id = p_venta for update;
  -- Con la mesa abierta ese dinero va a la caja de la mesa y se cuenta al cerrarla. Ya cerrada, es dinero que llegó tarde.
  if v.modo = 'mesa' and v.estado = 'abierta' then raise exception 'En una mesa abierta el dinero se cuenta al cerrarla'; end if;
  select * into h from public.finanzas_venta_hermanos where id = p_hermano and venta_id = p_venta;
  if not found then raise exception 'Ese hermano no está en esta venta'; end if;
  if coalesce(p_monto, 0) <= 0 then raise exception 'Escribe cuánto entregó'; end if;
  if coalesce(p_forma, 'mano') not in ('mano', 'banco') then raise exception 'Elige cómo lo entrega'; end if;
  if p_forma = 'banco' then
    if coalesce(p_comprobante, '') = '' and btrim(coalesce(p_nota, '')) = '' then raise exception 'Pon la foto o el número de la boleta'; end if;
  elsif coalesce(p_firma, '') = '' then raise exception 'Falta la firma de quien entrega';
  end if;
  if coalesce(p_firma2, '') = '' then raise exception 'Falta la firma de quien recibe'; end if;
  if p_comprobante is not null and p_comprobante not like v.iglesia_id::text || '/ventas/' || v.id::text || '/%' then raise exception 'La foto no es de esta venta'; end if;
  select nombre into v_yo from public.usuarios where id = auth.uid();
  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por, recibo_path)
  values (v.iglesia_id, v.caja_id, 'ingreso', round(p_monto, 2), left(v.nombre, 60),
    left('Entregó ' || h.nombre || case when p_forma = 'banco' then ' por el banco' else '' end || ' · recibió ' || coalesce(v_yo, ''), 300), auth.uid(), p_comprobante)
  returning id into v_mov;
  insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, hermano_id, caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota, movimiento_id, forma, comprobante_path)
  values (v.iglesia_id, 'hermano', v.id, h.id, v.caja_id, round(p_monto, 2), h.nombre, coalesce(v_yo, ''), h.nombre, nullif(p_firma, ''), p_firma2,
    left(coalesce(p_nota, ''), 300), v_mov, coalesce(p_forma, 'mano'), p_comprobante)
  returning * into e;
  return e;
end $$;

-- ---------- Entregar al tesorero, en cualquier circunstancia ----------
-- p_venta: el dinero de una venta; si es null, dinero de la caja p_caja que no viene de una venta.
-- p_entrega: quién entrega (vacío = yo). Sirve cuando lo anota el tesorero desde SU teléfono.
-- p_diezmo: cuánto de p_monto es el diezmo de la venta (pasa a la Caja general); el resto sigue siendo del grupo.
-- p_forma: 'mano' o 'banco' (pide la foto o el número de la boleta).
-- p_para_usuario: quién recibe, si tiene la app. Sin su firma queda "por confirmar" y le llega un aviso.
drop function if exists public.finanzas_entregar_tesorero(uuid, uuid, numeric, text, text, text, text);
create or replace function public.finanzas_entregar_tesorero(p_caja uuid, p_venta uuid, p_monto numeric, p_recibe text, p_firma text default null,
  p_nota text default '', p_firma2 text default null, p_entrega text default null, p_diezmo numeric default 0,
  p_forma text default 'mano', p_comprobante text default null, p_para_usuario uuid default null)
returns public.finanzas_entregas
language plpgsql security definer set search_path = public as $$
declare
  v_iglesia uuid := public.mi_iglesia_id();
  v_caja uuid := p_caja;
  v_que text;
  v_monto numeric := round(coalesce(p_monto, 0), 2);
  v_diezmo numeric := round(coalesce(p_diezmo, 0), 2);
  v_forma text := coalesce(p_forma, 'mano');
  v_yo text; v_de text; v_para text := btrim(coalesce(p_recibe, ''));
  v_hay numeric; v_tope numeric; v_de_mas numeric := 0;
  v_confirmar boolean := false;
  d record;
  e public.finanzas_entregas;
begin
  if p_venta is not null then
    if not public.wf_veo_venta(p_venta) then perform public.wf_sin_permiso('entregar el dinero de esta venta'); end if;
    select caja_id, nombre into v_caja, v_que from public.finanzas_ventas where id = p_venta for update;
  elsif v_caja is null or not public.wf_lidero_caja(v_caja) then
    perform public.wf_sin_permiso('entregar el dinero de esta caja');
  else
    select nombre into v_que from public.finanzas_cajas where id = v_caja for update;
  end if;
  if v_monto <= 0 then raise exception 'Escribe cuánto entregas'; end if;
  if p_para_usuario is not null then
    select btrim(u.nombre) into v_para from public.usuarios u where u.id = p_para_usuario and u.iglesia_id = v_iglesia and coalesce(u.estado, 'activo') = 'activo';
    if v_para is null then raise exception 'Esa persona no es de tu iglesia'; end if;
  end if;
  if char_length(v_para) = 0 then raise exception 'Escribe quién recibe'; end if;
  if v_forma not in ('mano', 'banco') then raise exception 'Elige cómo lo entregas'; end if;
  if v_forma = 'banco' and coalesce(p_comprobante, '') = '' and btrim(coalesce(p_nota, '')) = '' then raise exception 'Pon la foto o el número de la boleta'; end if;
  if p_comprobante is not null
     and p_comprobante not like (v_iglesia::text || (case when p_venta is not null then '/ventas/' || p_venta::text else '/cajas/' || v_caja::text end) || '/%') then
    raise exception 'La foto no es de esta entrega';
  end if;
  if coalesce(p_firma, '') = '' then
    if p_para_usuario is not null and p_para_usuario <> auth.uid() then v_confirmar := true;
    elsif v_forma <> 'banco' then raise exception 'Falta la firma de quien recibe';
    end if;
  end if;
  -- Por el banco basta la firma de quien lo anota: quien hizo el depósito o el tesorero que lo vio en la cuenta.
  if coalesce(p_firma2, '') = '' and (v_forma <> 'banco' or coalesce(p_firma, '') = '') then raise exception 'Falta la firma de quien entrega'; end if;

  -- Las compras ya van descontadas; pero si se pagaron con otro dinero, en la mano hay más y también se puede entregar.
  v_hay := case when p_venta is not null then public.wf_venta_en_manos(p_venta) else public.wf_saldo_caja(v_caja) end;
  v_tope := case when p_venta is not null then public.wf_venta_tope(p_venta) else v_hay end;
  if v_monto > v_tope then
    if p_venta is not null then raise exception 'De esta venta solo hay % por entregar', public.wf_monto_texto(greatest(v_tope, 0)); end if;
    raise exception 'Esa caja solo tiene %. Si hay más dinero, anota primero lo que entró.', public.wf_monto_texto(greatest(v_hay, 0));
  end if;
  if p_venta is not null then v_de_mas := greatest(0, v_monto - v_hay); end if;
  if v_diezmo < 0 or v_diezmo > v_monto then raise exception 'El diezmo no puede ser más que lo que entregas'; end if;
  if v_diezmo > 0 and p_venta is null then raise exception 'El diezmo sale de una venta'; end if;
  if v_diezmo > 0 and not public.wf_lidero_caja(v_caja) and v_diezmo > public.wf_diezmo_que_falta(p_venta) + 0.02 then
    raise exception 'El diezmo que falta de esta venta es %', public.wf_monto_texto(public.wf_diezmo_que_falta(p_venta));
  end if;

  select nombre into v_yo from public.usuarios where id = auth.uid();
  v_de := coalesce(nullif(left(btrim(coalesce(p_entrega, '')), 80), ''), v_yo, '');
  if v_diezmo > 0 then
    select * into d from public.wf_mover_diezmo(p_venta, v_diezmo, v_de, left(v_para, 80));
    insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, caja_id, origen_caja_id, monto, diezmo, de_nombre, para_nombre, firmo, firma, firma2, nota,
      movimiento_id, movimiento2_id, forma, comprobante_path, para_usuario_id, por_confirmar, de_mas)
    values (v_iglesia, 'tesorero', p_venta, v_caja, d.o_general, v_monto, v_diezmo, v_de, left(v_para, 80), left(v_para, 80), nullif(p_firma, ''), p_firma2,
      left(coalesce(p_nota, ''), 300), d.o_gasto, d.o_ingreso, v_forma, p_comprobante, p_para_usuario, v_confirmar, v_de_mas)
    returning * into e;
  else
    insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota,
      forma, comprobante_path, para_usuario_id, por_confirmar, de_mas)
    values (v_iglesia, 'tesorero', p_venta, v_caja, v_monto, v_de, left(v_para, 80), left(v_para, 80), nullif(p_firma, ''), p_firma2,
      left(coalesce(p_nota, ''), 300), v_forma, p_comprobante, p_para_usuario, v_confirmar, v_de_mas)
    returning * into e;
  end if;
  if v_confirmar then
    perform public.wf_avisar_finanzas(p_para_usuario, 'Confirma el dinero que recibiste',
      v_de || case when v_forma = 'banco' then ' dice que mandó por el banco ' else ' dice que te entregó ' end || public.wf_monto_texto(v_monto)
      || ' de ' || v_que || '. Ábrelo en Finanzas y confirma si lo recibiste.');
  end if;
  return e;
end $$;

-- Lo que me entregaron: primero lo que me toca confirmar y después lo ya recibido, para volver a encontrar el recibo. Trae el
-- nombre de la venta o de la caja, aunque yo no las vea (el tesorero de la iglesia no ve las cajas de los grupos).
create or replace function public.finanzas_me_entregaron()
returns table (id uuid, numero int, monto numeric, diezmo numeric, de_nombre text, para_nombre text, concepto text, caja text, forma text, comprobante_path text, nota text, creado_en timestamptz, por_confirmar boolean)
language sql stable security definer set search_path = public as $$
  select e.id, e.numero, e.monto, e.diezmo, e.de_nombre, e.para_nombre, coalesce(v.nombre, c.nombre), c.nombre, e.forma, e.comprobante_path, e.nota, e.creado_en, e.por_confirmar
    from public.finanzas_entregas e join public.finanzas_cajas c on c.id = e.caja_id left join public.finanzas_ventas v on v.id = e.venta_id
   where e.para_usuario_id = auth.uid() and e.iglesia_id = public.mi_iglesia_id() and e.anulada_en is null and public.wf_finanzas_activas()
   order by e.por_confirmar desc, e.creado_en desc limit 300
$$;

-- "Sí, lo recibí" (con mi firma) o "No lo recibí" (se anula y vuelve a quedar en manos de quien lo tenía).
create or replace function public.finanzas_confirmar_entrega(p_id uuid, p_recibido boolean, p_firma text default null, p_motivo text default '')
returns public.finanzas_entregas
language plpgsql security definer set search_path = public as $$
declare e public.finanzas_entregas; v_que text;
begin
  select * into e from public.finanzas_entregas where id = p_id and iglesia_id = public.mi_iglesia_id() for update;
  if not found or e.para_usuario_id is distinct from auth.uid() then perform public.wf_sin_permiso('confirmar esta entrega'); end if;
  if e.anulada_en is not null then raise exception 'Esa entrega se anuló'; end if;
  if not e.por_confirmar then raise exception 'Esa entrega ya estaba confirmada'; end if;
  select coalesce((select v.nombre from public.finanzas_ventas v where v.id = e.venta_id), (select c.nombre from public.finanzas_cajas c where c.id = e.caja_id)) into v_que;
  if p_recibido then
    if coalesce(p_firma, '') = '' then raise exception 'Falta tu firma'; end if;
    update public.finanzas_entregas set firma = p_firma, por_confirmar = false, confirmada_en = now() where id = p_id;
    perform public.wf_avisar_finanzas(e.creado_por, 'Entrega confirmada', e.para_nombre || ' confirmó que recibió ' || public.wf_monto_texto(e.monto) || ' de ' || v_que || '.');
  else
    if btrim(coalesce(p_motivo, '')) = '' then raise exception 'Escribe qué pasó'; end if;
    perform public.wf_anular_entrega_completa(p_id, 'No lo recibió: ' || btrim(p_motivo));
    perform public.wf_avisar_finanzas(e.creado_por, 'Dinero no recibido',
      e.para_nombre || ' dice que no recibió ' || public.wf_monto_texto(e.monto) || ' de ' || v_que || ': ' || btrim(p_motivo) || '. Vuelve a quedar por entregar.');
  end if;
  select * into e from public.finanzas_entregas where id = p_id;
  return e;
end $$;

-- ---------- Activar el diezmo de las ventas ----------
-- p_anteriores = false: las ventas que ya terminaron y no han dado diezmo se quedan así (sin nada pendiente).
drop function if exists public.finanzas_poner_diezmo(text, numeric);
create or replace function public.finanzas_poner_diezmo(p_modo text, p_pct numeric, p_anteriores boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare v_antes text;
begin
  if not public.wf_veo_finanzas() then perform public.wf_sin_permiso('cambiar el diezmo de las ventas'); end if;
  if p_modo not in ('no', 'ganancia', 'vendido') then raise exception 'Elige de qué se da el diezmo'; end if;
  if coalesce(p_pct, 0) <= 0 or p_pct > 100 then raise exception 'El porcentaje debe ser entre 1 y 100'; end if;
  select c.diezmo_ventas into v_antes from public.finanzas_config c where c.iglesia_id = public.mi_iglesia_id();
  update public.finanzas_config set diezmo_ventas = p_modo, diezmo_pct = round(p_pct, 2) where iglesia_id = public.mi_iglesia_id();
  if v_antes = 'no' and p_modo <> 'no' and not coalesce(p_anteriores, true) then
    update public.finanzas_ventas v set sin_diezmo = true
     where v.iglesia_id = public.mi_iglesia_id() and v.estado = 'cerrada' and not v.sin_diezmo
       and not exists (select 1 from public.finanzas_entregas e where e.venta_id = v.id and e.anulada_en is null
                        and (e.tipo = 'diezmo' or e.diezmo > 0));
  end if;
end $$;

-- ---------- Diezmo aparte: ahora también lo pasa la encargada (solo el que toca) ----------
drop function if exists public.finanzas_pagar_diezmo(uuid, numeric, text, text, text, text);
create or replace function public.finanzas_pagar_diezmo(p_venta uuid, p_monto numeric, p_recibe text,
  p_firma text, p_firma2 text, p_nota text default '', p_entrega text default null)
returns public.finanzas_entregas
language plpgsql security definer set search_path = public as $$
declare
  v public.finanzas_ventas;
  v_monto numeric := round(coalesce(p_monto, 0), 2);
  v_yo text; v_de text;
  v_tope numeric;
  v_en_manos numeric;
  d record;
  e public.finanzas_entregas;
begin
  select * into v from public.finanzas_ventas where id = p_venta and iglesia_id = public.mi_iglesia_id() for update;
  if not found or not public.wf_veo_venta(p_venta) then perform public.wf_sin_permiso('pasar el diezmo de esta venta'); end if;
  if v_monto <= 0 then raise exception 'Escribe cuánto es el diezmo'; end if;
  if char_length(btrim(coalesce(p_recibe, ''))) = 0 then raise exception 'Escribe quién recibe el diezmo'; end if;
  if coalesce(p_firma, '') = '' then raise exception 'Falta la firma de quien entrega'; end if;
  if coalesce(p_firma2, '') = '' then raise exception 'Falta la firma de quien recibe'; end if;
  if not public.wf_lidero_caja(v.caja_id) then
    v_tope := public.wf_diezmo_que_falta(p_venta) + 0.02;
    if v_monto > v_tope then raise exception 'El diezmo que falta de esta venta es %', public.wf_monto_texto(public.wf_diezmo_que_falta(p_venta)); end if;
  else
    -- Nunca más de lo que entró de la venta (o de lo que hay en su caja, si el dinero se anotó directo ahí).
    v_tope := greatest(public.wf_saldo_caja(v.caja_id), coalesce((select sum(x.monto) from public.finanzas_entregas x
      where x.venta_id = p_venta and x.anulada_en is null and x.tipo in ('hermano', 'mesa')), 0));
    if v_monto > v_tope then raise exception 'De esta venta solo entraron %', public.wf_monto_texto(greatest(v_tope, 0)); end if;
  end if;
  select nombre into v_yo from public.usuarios where id = auth.uid();
  v_de := coalesce(nullif(left(btrim(coalesce(p_entrega, '')), 80), ''), v_yo, '');
  v_en_manos := public.wf_venta_en_manos(p_venta);
  select * into d from public.wf_mover_diezmo(p_venta, v_monto, v_de, left(btrim(p_recibe), 80));
  insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, caja_id, origen_caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota, movimiento_id, movimiento2_id, forma)
  values (v.iglesia_id, 'diezmo', v.id, v.caja_id, d.o_general, v_monto, v_de, left(btrim(p_recibe), 80), v_de, p_firma, p_firma2,
    left(coalesce(p_nota, ''), 300), d.o_gasto, d.o_ingreso, case when v_en_manos < v_monto then 'cuentas' else 'mano' end)
  returning * into e;
  return e;
end $$;

-- ---------- Cerrar la mesa: dice quién cobró (aunque lo anote el líder) y guarda su gasto de ingredientes ----------
-- p_contado = lo que entró de la venta (es lo que entra a la caja). p_hay = lo que se contó de verdad en la mesa: si las compras
-- se pagaron con ese mismo dinero, hay menos (se vendieron 300, se compraron 100: hay 200) y el recibo lo dice así.
drop function if exists public.finanzas_cerrar_mesa(uuid, numeric, text, text, numeric, text, text);
create or replace function public.finanzas_cerrar_mesa(p_venta uuid, p_contado numeric, p_recibe text, p_firma text,
  p_gasto numeric default 0, p_nota text default '', p_firma2 text default null, p_entrega text default null, p_hay numeric default null)
returns public.finanzas_entregas
language plpgsql security definer set search_path = public as $$
declare
  v public.finanzas_ventas;
  v_vendido numeric := 0;
  v_yo text; v_de text;
  v_mov uuid;
  v_ingredientes uuid;
  e public.finanzas_entregas;
begin
  if not public.wf_veo_venta(p_venta) then perform public.wf_sin_permiso('cerrar esta mesa'); end if;
  select * into v from public.finanzas_ventas where id = p_venta for update;
  if v.modo <> 'mesa' then raise exception 'Esta venta no es de mesa'; end if;
  if v.estado <> 'abierta' then raise exception 'Esta mesa ya se cerró'; end if;
  if coalesce(p_contado, 0) <= 0 then raise exception 'Escribe cuánto dinero hay'; end if;
  if coalesce(p_gasto, 0) < 0 then raise exception 'El gasto no puede ser negativo'; end if;
  if p_hay < 0 or p_hay > p_contado then raise exception 'Revisa cuánto dinero contaste'; end if;
  if char_length(btrim(coalesce(p_recibe, ''))) = 0 then raise exception 'Escribe quién recibe el dinero'; end if;
  if coalesce(p_firma, '') = '' then raise exception 'Falta la firma de quien recibe'; end if;
  if coalesce(p_firma2, '') = '' then raise exception 'Falta la firma de quien entrega'; end if;
  select coalesce(sum(coalesce((v.vendido->>(p->>'id'))::numeric, 0) * coalesce((p->>'precio')::numeric, 0)), 0)
    into v_vendido from jsonb_array_elements(v.productos) p;
  select nombre into v_yo from public.usuarios where id = auth.uid();
  v_de := coalesce(nullif(left(btrim(coalesce(p_entrega, '')), 80), ''), v_yo, '');

  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
  values (v.iglesia_id, v.caja_id, 'ingreso', round(p_contado, 2), left(v.nombre, 60),
    left('Venta en mesa · cobró ' || v_de || ' · recibió ' || btrim(p_recibe), 300), auth.uid())
  returning id into v_mov;
  if coalesce(p_gasto, 0) > 0 then
    insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
    values (v.iglesia_id, v.caja_id, 'gasto', round(p_gasto, 2), 'Ingredientes', left('Para ' || v.nombre, 300), auth.uid())
    returning id into v_ingredientes;
  end if;

  insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota, movimiento_id, movimiento2_id)
  values (v.iglesia_id, 'mesa', v.id, v.caja_id, round(p_contado, 2), v_de, left(btrim(p_recibe), 80),
    left(btrim(p_recibe), 80), p_firma, p_firma2, left(coalesce(p_nota, ''), 300), v_mov, v_ingredientes)
  returning * into e;

  perform set_config('wf.mesa_rpc', '1', true);
  update public.finanzas_ventas set estado = 'cerrada',
    -- Si no se tocaron los botones, lo vendido es lo que entró.
    cierre = jsonb_build_object('vendido', round(case when v_vendido > 0 then v_vendido else p_contado end, 2), 'contado', round(p_contado, 2), 'hay', round(coalesce(p_hay, p_contado), 2), 'gasto', round(coalesce(p_gasto, 0), 2),
      'entrega_id', e.id, 'cerrado_en', now(), 'cerro', v_de)
   where id = p_venta;
  perform set_config('wf.mesa_rpc', '', true);
  return e;
end $$;

-- ---------- Anular: todo lo que venía junto ----------
create or replace function public.finanzas_anular_entrega(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare e public.finanzas_entregas;
begin
  select * into e from public.finanzas_entregas where id = p_id and iglesia_id = public.mi_iglesia_id();
  -- Quien maneja cualquiera de las dos cajas; y quien la anotó, mientras el tesorero no la confirme.
  if not found or not (public.wf_lidero_caja(e.caja_id) or (e.origen_caja_id is not null and public.wf_lidero_caja(e.origen_caja_id))
     or (e.por_confirmar and e.creado_por = auth.uid())) then perform public.wf_sin_permiso('anular entregas'); end if;
  if char_length(btrim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribe por qué se anula'; end if;
  if e.anulada_en is not null then raise exception 'Esa entrega ya está anulada'; end if;
  if e.tipo = 'inversion' and public.wf_inversion_en_manos(e.venta_id) < e.monto then
    raise exception 'Con ese dinero ya se compró: anula primero esas compras';
  end if;
  perform public.wf_anular_entrega_completa(p_id, p_motivo);
end $$;

create or replace function public.finanzas_anular_movimiento(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare m public.finanzas_movimientos; v_entrega uuid; v_gasto uuid;
begin
  select * into m from public.finanzas_movimientos where id = p_id and iglesia_id = public.mi_iglesia_id();
  if not found or not public.wf_lidero_caja(m.caja_id) then perform public.wf_sin_permiso('anular movimientos'); end if;
  if char_length(btrim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribe por qué se anula'; end if;
  if m.anulado_en is not null or m.conteo_id is not null then raise exception 'Ese movimiento ya no se puede anular'; end if;
  -- Si venía con una entrega o con una compra de la venta, se anula completa (si no, las cuentas quedaban a medias).
  select id into v_entrega from public.finanzas_entregas where p_id in (movimiento_id, movimiento2_id) and anulada_en is null limit 1;
  if v_entrega is not null then perform public.finanzas_anular_entrega(v_entrega, p_motivo); return; end if;
  select id into v_gasto from public.finanzas_venta_gastos where movimiento_id = p_id and anulado_en is null limit 1;
  if v_gasto is not null then perform public.finanzas_anular_gasto_venta(v_gasto, p_motivo); return; end if;
  update public.finanzas_movimientos set anulado_en = now(), anulado_por = auth.uid(), motivo_anulacion = left(btrim(p_motivo), 200) where id = p_id;
end $$;

-- ---------- Pasar dinero de una caja a otra ----------
-- firma = quien entrega, firma2 = quien recibe. Ayuda a necesitados recibe, pero su dinero nunca sale a otra caja.
create or replace function public.finanzas_pasar_entre_cajas(p_de uuid, p_a uuid, p_monto numeric, p_entrega text, p_recibe text,
  p_firma text, p_firma2 text, p_nota text default '')
returns public.finanzas_entregas
language plpgsql security definer set search_path = public as $$
declare
  a public.finanzas_cajas; b public.finanzas_cajas;
  v_monto numeric := round(coalesce(p_monto, 0), 2);
  v_de text; v_para text := left(btrim(coalesce(p_recibe, '')), 80);
  v_nota text := btrim(coalesce(p_nota, ''));
  v_gasto uuid; v_ingreso uuid;
  e public.finanzas_entregas;
begin
  select * into a from public.finanzas_cajas where id = p_de and iglesia_id = public.mi_iglesia_id() and not archivada for update;
  if not found or not public.wf_lidero_caja(p_de) then perform public.wf_sin_permiso('sacar dinero de esa caja'); end if;
  if a.tipo = 'ayuda' then raise exception 'El dinero de % es solo para ayudar: no pasa a otra caja', a.nombre; end if;
  select * into b from public.finanzas_cajas where id = p_a and iglesia_id = a.iglesia_id and not archivada;
  if not found then raise exception 'Elige a qué caja pasa el dinero'; end if;
  if a.id = b.id then raise exception 'Elige dos cajas distintas'; end if;
  if v_monto <= 0 then raise exception 'Escribe cuánto pasas'; end if;
  if char_length(v_para) = 0 then raise exception 'Escribe quién recibe'; end if;
  if coalesce(p_firma, '') = '' then raise exception 'Falta la firma de quien entrega'; end if;
  if coalesce(p_firma2, '') = '' then raise exception 'Falta la firma de quien recibe'; end if;
  if v_monto > public.wf_saldo_caja(p_de) then raise exception '% solo tiene %', a.nombre, public.wf_monto_texto(greatest(public.wf_saldo_caja(p_de), 0)); end if;
  select coalesce(nullif(left(btrim(coalesce(p_entrega, '')), 80), ''), u.nombre, '') into v_de from public.usuarios u where u.id = auth.uid();
  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
  values (a.iglesia_id, a.id, 'gasto', v_monto, 'Paso entre cajas', left('A ' || b.nombre || ' · recibió ' || v_para || case when v_nota <> '' then ' · ' || v_nota else '' end, 300), auth.uid())
  returning id into v_gasto;
  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
  values (a.iglesia_id, b.id, 'ingreso', v_monto, 'Paso entre cajas', left('De ' || a.nombre || ' · entregó ' || v_de || case when v_nota <> '' then ' · ' || v_nota else '' end, 300), auth.uid())
  returning id into v_ingreso;
  insert into public.finanzas_entregas (iglesia_id, tipo, caja_id, origen_caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota, movimiento_id, movimiento2_id)
  values (a.iglesia_id, 'traspaso', a.id, b.id, v_monto, v_de, v_para, v_de, p_firma, p_firma2, left(v_nota, 300), v_gasto, v_ingreso)
  returning * into e;
  return e;
end $$;

-- ---------- Darle dinero a una persona, con su firma (ayuda, un pago, una compra) ----------
create or replace function public.finanzas_dar_dinero(p_caja uuid, p_monto numeric, p_categoria text, p_para text,
  p_firma text, p_firma2 text, p_nota text default '', p_fecha date default null, p_recibo_path text default null)
returns public.finanzas_entregas
language plpgsql security definer set search_path = public as $$
declare
  v_iglesia uuid := public.mi_iglesia_id();
  v_yo text;
  v_para text := left(btrim(coalesce(p_para, '')), 80);
  v_nota text := btrim(coalesce(p_nota, ''));
  v_mov uuid;
  e public.finanzas_entregas;
begin
  if p_caja is null or not public.wf_lidero_caja(p_caja) then perform public.wf_sin_permiso('sacar dinero de esa caja'); end if;
  if coalesce(p_monto, 0) <= 0 then raise exception 'Escribe cuánto das'; end if;
  if char_length(v_para) = 0 then raise exception 'Escribe a quién se lo das'; end if;
  if coalesce(p_firma, '') = '' then raise exception 'Falta la firma de quien entrega'; end if;
  if coalesce(p_firma2, '') = '' then raise exception 'Falta la firma de quien recibe'; end if;
  if p_recibo_path is not null and p_recibo_path not like v_iglesia::text || '/%' then raise exception 'La foto no es de tu iglesia'; end if;
  select nombre into v_yo from public.usuarios where id = auth.uid();
  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, fecha, nota, creado_por, recibo_path)
  values (v_iglesia, p_caja, 'gasto', round(p_monto, 2), left(coalesce(nullif(btrim(p_categoria), ''), 'Otro'), 60), coalesce(p_fecha, public.wf_hoy_iglesia()),
    left('A ' || v_para || case when v_nota <> '' then ' · ' || v_nota else '' end, 300), auth.uid(), p_recibo_path)
  returning id into v_mov;
  insert into public.finanzas_entregas (iglesia_id, tipo, caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota, movimiento_id)
  values (v_iglesia, 'salida', p_caja, round(p_monto, 2), coalesce(v_yo, ''), v_para, coalesce(v_yo, ''), p_firma, p_firma2, left(v_nota, 300), v_mov)
  returning * into e;
  return e;
end $$;

-- ---------- Devolverle a una CAJA lo que puso para la venta (antes solo a un hermano) ----------
drop function if exists public.finanzas_inversion_reembolsar(uuid, numeric, text, text, text, text);
create or replace function public.finanzas_inversion_reembolsar(p_venta uuid, p_monto numeric, p_para text,
  p_firma text, p_firma2 text, p_nota text default '', p_caja uuid default null)
returns public.finanzas_entregas
language plpgsql security definer set search_path = public as $$
declare
  v public.finanzas_ventas;
  v_yo text;
  v_debe numeric;
  v_en_manos numeric;
  v_mov uuid; v_mov2 uuid;
  e public.finanzas_entregas;
begin
  if not public.wf_veo_venta(p_venta) then perform public.wf_sin_permiso('devolver dinero de esta venta'); end if;
  select * into v from public.finanzas_ventas where id = p_venta for update;
  if coalesce(p_monto, 0) <= 0 then raise exception 'Escribe cuánto le devuelves'; end if;
  if char_length(btrim(coalesce(p_para, ''))) = 0 then raise exception 'Escribe a quién le devuelves'; end if;
  if coalesce(p_firma, '') = '' then raise exception 'Falta la firma de quien entrega'; end if;
  if coalesce(p_firma2, '') = '' then raise exception 'Falta la firma de quien recibe'; end if;
  if p_caja is null then
    v_debe := public.wf_inversion_se_debe(p_venta, p_para);
    if round(p_monto, 2) > v_debe then raise exception 'A % solo se le debe %', btrim(p_para), v_debe; end if;
  else
    if p_caja = v.caja_id then raise exception 'Ese dinero salió de la misma caja de la venta: no hay nada que devolver'; end if;
    select coalesce(sum(case when x.tipo = 'inversion' then x.monto else -x.monto end), 0) into v_debe from public.finanzas_entregas x
     where x.venta_id = p_venta and x.origen_caja_id = p_caja and x.tipo in ('inversion', 'devolucion', 'reembolso') and x.anulada_en is null;
    if round(p_monto, 2) > v_debe then raise exception 'A esa caja solo se le debe %', public.wf_monto_texto(v_debe); end if;
  end if;
  select nombre into v_yo from public.usuarios where id = auth.uid();
  v_en_manos := public.wf_venta_en_manos(p_venta);
  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
  values (v.iglesia_id, v.caja_id, 'gasto', round(p_monto, 2), 'Devolución de inversión',
    left('De ' || v.nombre || ' · a ' || btrim(p_para) || ' · entregó ' || coalesce(v_yo, ''), 300), auth.uid())
  returning id into v_mov;
  if p_caja is not null then
    insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
    values (v.iglesia_id, p_caja, 'ingreso', round(p_monto, 2), 'Devolución de inversión',
      left('De ' || v.nombre || ' · entregó ' || coalesce(v_yo, '') || ' · recibió ' || btrim(p_para), 300), auth.uid())
    returning id into v_mov2;
  end if;
  insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, caja_id, origen_caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota, movimiento_id, movimiento2_id, forma)
  values (v.iglesia_id, 'reembolso', v.id, v.caja_id, p_caja, round(p_monto, 2), coalesce(v_yo, ''), left(btrim(p_para), 80),
    coalesce(v_yo, ''), p_firma, p_firma2, left(coalesce(p_nota, ''), 300), v_mov, v_mov2, case when v_en_manos < round(p_monto, 2) then 'cuentas' else 'mano' end)
  returning * into e;
  return e;
end $$;

-- Devolver lo que sobró a una caja: descuenta también lo que ya se le devolvió de las ganancias.
create or replace function public.finanzas_inversion_devolver(p_venta uuid, p_monto numeric, p_caja uuid, p_para text,
  p_firma text, p_firma2 text, p_nota text default '')
returns public.finanzas_entregas
language plpgsql security definer set search_path = public as $$
declare
  v public.finanzas_ventas;
  v_yo text;
  v_mov uuid;
  v_de_caja numeric;
  e public.finanzas_entregas;
begin
  if not public.wf_veo_venta(p_venta) then perform public.wf_sin_permiso('devolver dinero de esta venta'); end if;
  select * into v from public.finanzas_ventas where id = p_venta for update;
  if coalesce(p_monto, 0) <= 0 then raise exception 'Escribe cuánto devuelves'; end if;
  if char_length(btrim(coalesce(p_para, ''))) = 0 then raise exception 'Escribe quién recibe'; end if;
  if coalesce(p_firma, '') = '' then raise exception 'Falta la firma de quien entrega'; end if;
  if coalesce(p_firma2, '') = '' then raise exception 'Falta la firma de quien recibe'; end if;
  if round(p_monto, 2) > public.wf_inversion_en_manos(p_venta) then
    raise exception 'No puedes devolver más de lo que sobra (%)', public.wf_inversion_en_manos(p_venta);
  end if;
  if p_caja is not null then
    select coalesce(sum(case when tipo = 'inversion' then monto else -monto end), 0) into v_de_caja
      from public.finanzas_entregas where venta_id = p_venta and origen_caja_id = p_caja and tipo in ('inversion', 'devolucion', 'reembolso') and anulada_en is null;
    if round(p_monto, 2) > v_de_caja then raise exception 'A esa caja solo se le puede devolver lo que salió de ella (%)', v_de_caja; end if;
  elsif round(p_monto, 2) > public.wf_inversion_se_debe(p_venta, p_para) then
    raise exception 'A % solo se le puede devolver lo que puso (%)', btrim(p_para), public.wf_inversion_se_debe(p_venta, p_para);
  end if;
  select nombre into v_yo from public.usuarios where id = auth.uid();
  if p_caja is not null then
    insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
    values (v.iglesia_id, p_caja, 'ingreso', round(p_monto, 2), 'Sobró de la inversión',
      left('De ' || v.nombre || ' · entregó ' || coalesce(v_yo, '') || ' · recibió ' || btrim(p_para), 300), auth.uid())
    returning id into v_mov;
  end if;
  insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, caja_id, origen_caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota, movimiento_id)
  values (v.iglesia_id, 'devolucion', v.id, v.caja_id, p_caja, round(p_monto, 2), coalesce(v_yo, ''), left(btrim(p_para), 80),
    coalesce(v_yo, ''), p_firma, p_firma2, left(coalesce(p_nota, ''), 300), v_mov)
  returning * into e;
  return e;
end $$;

-- ---------- Quién se lleva la ofrenda ya contada ----------
create or replace function public.finanzas_conteo_entregar(p_id uuid, p_recibe text, p_firma text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.wf_veo_finanzas() then perform public.wf_sin_permiso('anotar quién recibe la ofrenda'); end if;
  if char_length(btrim(coalesce(p_recibe, ''))) = 0 then raise exception 'Escribe quién se lleva el dinero'; end if;
  if coalesce(p_firma, '') = '' then raise exception 'Falta la firma de quien se lo lleva'; end if;
  update public.finanzas_conteos set lo_lleva = left(btrim(p_recibe), 80), firma3 = p_firma, lleva_en = now()
   where id = p_id and iglesia_id = public.mi_iglesia_id() and estado = 'cerrado' and lleva_en is null;
  if not found then raise exception 'Ese conteo ya dice quién se llevó el dinero, o todavía no está cerrado'; end if;
end $$;

-- ---------- Quién ve qué ----------
-- Una entrega la ve también quien la recibe y quien maneja la otra caja (el diezmo que entró a la Caja general).
drop policy if exists finanzas_entregas_ver on public.finanzas_entregas;
create policy finanzas_entregas_ver on public.finanzas_entregas for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and (public.wf_lidero_caja(caja_id)
    or (venta_id is not null and public.wf_veo_venta(venta_id))
    or (origen_caja_id is not null and public.wf_lidero_caja(origen_caja_id))
    or (para_usuario_id = auth.uid() and public.wf_finanzas_activas())));

-- Nombres de las cajas (sin saldos): también para el líder o tesorero de una caja, aunque no tenga ventas.
create or replace function public.finanzas_cajas_nombres() returns table (id uuid, nombre text, puedo_sacar boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.nombre, public.wf_lidero_caja(c.id) from public.finanzas_cajas c
   where c.iglesia_id = public.mi_iglesia_id() and not c.archivada and c.tipo <> 'ayuda'
     and (public.wf_veo_finanzas()
       or exists (select 1 from public.finanzas_cajas k where k.iglesia_id = c.iglesia_id and not k.archivada and public.wf_lidero_caja(k.id))
       or exists (select 1 from public.finanzas_ventas v where v.iglesia_id = c.iglesia_id and public.wf_veo_venta(v.id)))
   order by c.nombre
$$;

-- La pestaña: la encargada la conserva mientras tenga dinero por entregar o recibos de los últimos 30 días, y sale a quien
-- le toca confirmar una entrega. "tesorero" = el tesorero de la Caja general (el de la iglesia).
drop function if exists public.finanzas_estado();
create function public.finanzas_estado()
returns table (activo boolean, veo boolean, doy_acceso boolean, fundador uuid, moneda text, parcial boolean,
  version int, tesorero_id uuid, tesorero_nombre text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_iglesia uuid := public.mi_iglesia_id();
  v_yo uuid := auth.uid();
begin
  version := 2;
  activo := coalesce(public.wf_finanzas_activas(), false);
  veo := false; doy_acceso := false; parcial := false;
  moneda := coalesce((select c.moneda from public.finanzas_config c where c.iglesia_id = v_iglesia), 'Q');
  if activo and v_yo is not null then
    veo := public.wf_veo_finanzas();
    doy_acceso := public.wf_doy_acceso_finanzas();
    if veo then
      fundador := public.wf_fundador_iglesia(v_iglesia);
    else
      parcial := exists (select 1 from public.finanzas_cajas c join public.ministerios m on m.id = c.ministerio_id
                          where c.iglesia_id = v_iglesia and not c.archivada and m.lider_id = v_yo)
        or exists (select 1 from public.finanzas_cajas c
                    where c.iglesia_id = v_iglesia and not c.archivada and (c.tesorero_id = v_yo or v_yo = any(c.vendedores)))
        or exists (select 1 from public.finanzas_ventas v where v.iglesia_id = v_iglesia and v.estado = 'abierta'
                    and (v.encargado_id = v_yo or v_yo = any(v.ayudantes)))
        or exists (select 1 from public.finanzas_ventas v where v.iglesia_id = v_iglesia and v.estado = 'cerrada'
                    and (v.encargado_id = v_yo or v.creado_por = v_yo)
                    and (exists (select 1 from public.finanzas_entregas e where e.venta_id = v.id and e.creado_en > now() - interval '30 days')
                         or public.wf_venta_en_manos(v.id) > 0))
        or exists (select 1 from public.finanzas_entregas e where e.para_usuario_id = v_yo and e.iglesia_id = v_iglesia and e.por_confirmar and e.anulada_en is null);
    end if;
    if veo or parcial then
      select u.id, u.nombre into tesorero_id, tesorero_nombre from public.finanzas_cajas c join public.usuarios u on u.id = c.tesorero_id
       where c.iglesia_id = v_iglesia and c.tipo = 'general' and not c.archivada and coalesce(u.estado, 'activo') = 'activo' limit 1;
    end if;
  end if;
  return next;
end $$;

-- ---------- Permisos ----------
revoke execute on function public.finanzas_estado(), public.finanzas_cerrar_venta(uuid, boolean), public.finanzas_poner_diezmo(text, numeric, boolean),
  public.finanzas_recibir_de_hermano(uuid, uuid, numeric, text, text, text, text, text),
  public.finanzas_entregar_tesorero(uuid, uuid, numeric, text, text, text, text, text, numeric, text, text, uuid),
  public.finanzas_me_entregaron(), public.finanzas_confirmar_entrega(uuid, boolean, text, text),
  public.finanzas_pagar_diezmo(uuid, numeric, text, text, text, text, text),
  public.finanzas_cerrar_mesa(uuid, numeric, text, text, numeric, text, text, text, numeric),
  public.finanzas_pasar_entre_cajas(uuid, uuid, numeric, text, text, text, text, text),
  public.finanzas_dar_dinero(uuid, numeric, text, text, text, text, text, date, text),
  public.finanzas_inversion_reembolsar(uuid, numeric, text, text, text, text, uuid),
  public.finanzas_conteo_entregar(uuid, text, text) from public, anon;
grant execute on function public.finanzas_estado(), public.finanzas_cerrar_venta(uuid, boolean), public.finanzas_poner_diezmo(text, numeric, boolean),
  public.finanzas_recibir_de_hermano(uuid, uuid, numeric, text, text, text, text, text),
  public.finanzas_entregar_tesorero(uuid, uuid, numeric, text, text, text, text, text, numeric, text, text, uuid),
  public.finanzas_me_entregaron(), public.finanzas_confirmar_entrega(uuid, boolean, text, text),
  public.finanzas_pagar_diezmo(uuid, numeric, text, text, text, text, text),
  public.finanzas_cerrar_mesa(uuid, numeric, text, text, numeric, text, text, text, numeric),
  public.finanzas_pasar_entre_cajas(uuid, uuid, numeric, text, text, text, text, text),
  public.finanzas_dar_dinero(uuid, numeric, text, text, text, text, text, date, text),
  public.finanzas_inversion_reembolsar(uuid, numeric, text, text, text, text, uuid),
  public.finanzas_conteo_entregar(uuid, text, text) to authenticated;
notify pgrst, 'reload schema';
