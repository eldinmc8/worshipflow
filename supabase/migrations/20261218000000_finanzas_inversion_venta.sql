-- Inversión de una venta (Eldin, 2026-12-18): el dinero para comprar lo que se vende.
-- 1) Pedir para invertir: sale de una caja (gasto en esa caja) o lo pone un hermano de su bolsa. Firman los dos.
-- 2) Gastos de la venta: lo que se compró (con foto de la factura si se quiere). No mueve cajas: ese dinero ya salió.
-- 3) Devolver lo que sobró: vuelve a la caja de donde salió (ingreso) o al hermano. Firman los dos.
-- 4) Devolverle al hermano lo que puso: sale de la caja de la venta (gasto). Firman los dos.
-- Todo se anota en finanzas_entregas (recibo numerado, dos firmas, se anula con motivo). En estos tipos
-- firma = quien entrega y firma2 = quien recibe (igual que 'hermano').

alter table public.finanzas_entregas drop constraint if exists finanzas_entregas_tipo_check;
alter table public.finanzas_entregas add constraint finanzas_entregas_tipo_check
  check (tipo in ('hermano', 'tesorero', 'mesa', 'inversion', 'devolucion', 'reembolso'));
-- De qué caja salió (o a cuál vuelve) el dinero de la inversión; null = lo puso un hermano.
alter table public.finanzas_entregas add column if not exists origen_caja_id uuid references public.finanzas_cajas(id) on delete restrict;

create table if not exists public.finanzas_venta_gastos (
  id uuid primary key default gen_random_uuid(),
  iglesia_id uuid not null default public.mi_iglesia_id() references public.iglesias(id) on delete cascade,
  venta_id uuid not null references public.finanzas_ventas(id) on delete restrict,
  descripcion text not null check (char_length(btrim(descripcion)) between 1 and 120),
  monto numeric(14,2) not null check (monto > 0 and monto < 1000000000),
  recibo_path text check (char_length(recibo_path) <= 300),
  creado_por uuid not null default auth.uid(),
  creado_en timestamptz not null default now(),
  anulado_en timestamptz,
  anulado_por uuid,
  motivo_anulacion text check (char_length(motivo_anulacion) <= 200)
);
create index if not exists finanzas_venta_gastos_venta on public.finanzas_venta_gastos (venta_id);

alter table public.finanzas_venta_gastos enable row level security;
drop policy if exists finanzas_venta_gastos_ver on public.finanzas_venta_gastos;
create policy finanzas_venta_gastos_ver on public.finanzas_venta_gastos for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_veo_venta(venta_id));
drop policy if exists finanzas_venta_gastos_crear on public.finanzas_venta_gastos;
create policy finanzas_venta_gastos_crear on public.finanzas_venta_gastos for insert to authenticated
  with check (iglesia_id = public.mi_iglesia_id() and public.wf_veo_venta(venta_id) and creado_por = auth.uid()
    and anulado_en is null and anulado_por is null and motivo_anulacion is null);
-- Sin update/delete directos: se anula con finanzas_anular_gasto_venta.
grant select, insert on public.finanzas_venta_gastos to authenticated;

-- Cuánto dinero de la inversión hay en manos (lo recibido menos lo gastado y lo devuelto).
create or replace function public.wf_inversion_en_manos(p_venta uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select sum(monto) from public.finanzas_entregas where venta_id = p_venta and tipo = 'inversion' and anulada_en is null), 0)
       - coalesce((select sum(monto) from public.finanzas_venta_gastos where venta_id = p_venta and anulado_en is null), 0)
       - coalesce((select sum(monto) from public.finanzas_entregas where venta_id = p_venta and tipo = 'devolucion' and anulada_en is null), 0)
$$;

-- Lo que se le debe a un hermano que puso dinero (lo que puso menos lo que ya se le devolvió).
create or replace function public.wf_inversion_se_debe(p_venta uuid, p_persona text) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select sum(monto) from public.finanzas_entregas where venta_id = p_venta and tipo = 'inversion' and anulada_en is null
                     and origen_caja_id is null and lower(btrim(de_nombre)) = lower(btrim(p_persona))), 0)
       - coalesce((select sum(monto) from public.finanzas_entregas where venta_id = p_venta and tipo in ('devolucion', 'reembolso') and anulada_en is null
                     and origen_caja_id is null and lower(btrim(para_nombre)) = lower(btrim(p_persona))), 0)
$$;

-- 1) Recibir dinero para invertir. p_caja = de qué caja sale (null = lo pone p_de de su bolsa).
-- firma = quien entrega (p_de), firma2 = quien recibe (yo).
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
  if p_caja is not null then
    select nombre into v_caja_nombre from public.finanzas_cajas where id = p_caja and iglesia_id = v.iglesia_id and not archivada;
    if not found then raise exception 'Esa caja no existe'; end if;
  end if;
  select nombre into v_yo from public.usuarios where id = auth.uid();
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

-- 3) Devolver lo que sobró: a la caja de donde salió (p_caja) o al hermano que lo puso (p_caja null, p_para = su nombre).
-- firma = quien entrega (yo), firma2 = quien recibe (p_para).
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
      from public.finanzas_entregas where venta_id = p_venta and origen_caja_id = p_caja and tipo in ('inversion', 'devolucion') and anulada_en is null;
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

-- 4) Devolverle a un hermano lo que puso y se gastó: sale de la caja de la venta (gasto).
-- firma = quien entrega (yo), firma2 = el hermano.
create or replace function public.finanzas_inversion_reembolsar(p_venta uuid, p_monto numeric, p_para text,
  p_firma text, p_firma2 text, p_nota text default '')
returns public.finanzas_entregas
language plpgsql security definer set search_path = public as $$
declare
  v public.finanzas_ventas;
  v_yo text;
  v_mov uuid;
  e public.finanzas_entregas;
begin
  if not public.wf_veo_venta(p_venta) then perform public.wf_sin_permiso('devolver dinero de esta venta'); end if;
  select * into v from public.finanzas_ventas where id = p_venta for update;
  if coalesce(p_monto, 0) <= 0 then raise exception 'Escribe cuánto le devuelves'; end if;
  if char_length(btrim(coalesce(p_para, ''))) = 0 then raise exception 'Escribe a quién le devuelves'; end if;
  if coalesce(p_firma, '') = '' then raise exception 'Falta la firma de quien entrega'; end if;
  if coalesce(p_firma2, '') = '' then raise exception 'Falta la firma de quien recibe'; end if;
  if round(p_monto, 2) > public.wf_inversion_se_debe(p_venta, p_para) then
    raise exception 'A % solo se le debe %', btrim(p_para), public.wf_inversion_se_debe(p_venta, p_para);
  end if;
  select nombre into v_yo from public.usuarios where id = auth.uid();
  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
  values (v.iglesia_id, v.caja_id, 'gasto', round(p_monto, 2), 'Devolución de inversión',
    left('De ' || v.nombre || ' · a ' || btrim(p_para) || ' · entregó ' || coalesce(v_yo, ''), 300), auth.uid())
  returning id into v_mov;
  insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, caja_id, origen_caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota, movimiento_id)
  values (v.iglesia_id, 'reembolso', v.id, v.caja_id, null, round(p_monto, 2), coalesce(v_yo, ''), left(btrim(p_para), 80),
    coalesce(v_yo, ''), p_firma, p_firma2, left(coalesce(p_nota, ''), 300), v_mov)
  returning * into e;
  return e;
end $$;

-- Anular un gasto de la venta: quien lo anotó o el líder de la caja (o quien ve todo).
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
end $$;

-- Nombres de las cajas (sin saldos) para elegir de dónde sale la inversión.
create or replace function public.finanzas_cajas_nombres() returns table (id uuid, nombre text)
language sql stable security definer set search_path = public as $$
  select c.id, c.nombre from public.finanzas_cajas c
   where c.iglesia_id = public.mi_iglesia_id() and not c.archivada and c.tipo <> 'ayuda'
     and (public.wf_veo_finanzas() or exists (select 1 from public.finanzas_ventas v where v.iglesia_id = c.iglesia_id and public.wf_veo_venta(v.id)))
   order by c.nombre
$$;

revoke execute on function public.wf_inversion_en_manos(uuid), public.wf_inversion_se_debe(uuid, text),
  public.finanzas_inversion_recibir(uuid, numeric, uuid, text, text, text, text),
  public.finanzas_inversion_devolver(uuid, numeric, uuid, text, text, text, text),
  public.finanzas_inversion_reembolsar(uuid, numeric, text, text, text, text),
  public.finanzas_anular_gasto_venta(uuid, text), public.finanzas_cajas_nombres() from public, anon;
grant execute on function public.finanzas_inversion_recibir(uuid, numeric, uuid, text, text, text, text),
  public.finanzas_inversion_devolver(uuid, numeric, uuid, text, text, text, text),
  public.finanzas_inversion_reembolsar(uuid, numeric, text, text, text, text),
  public.finanzas_anular_gasto_venta(uuid, text), public.finanzas_cajas_nombres() to authenticated;
