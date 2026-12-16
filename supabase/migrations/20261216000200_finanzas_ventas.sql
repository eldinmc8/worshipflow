-- Finanzas, segunda entrega (Eldin, 2026-12-16). Ver 20261216000000_finanzas.sql.
--
-- · El LÍDER de un grupo ve y maneja la caja de su grupo (finanzas_cajas.ministerio_id), y nada más.
-- · Ventas de un grupo (finanzas_ventas): nombre, precio por unidad y un encargado (cualquier miembro).
--   A cada hermano se le asigna cuánto le toca (finanzas_venta_hermanos; puede no tener cuenta en la app).
-- · Cuando un hermano entrega el dinero, el encargado lo anota en SU teléfono y el hermano firma ahí mismo
--   (finanzas_recibir_de_hermano): entra como ingreso a la caja del grupo, con recibo numerado.
-- · Cuando el encargado le entrega lo juntado al tesorero (finanzas_entregar_tesorero) queda la constancia
--   firmada por quien recibe. No mueve dinero entre cajas: la caja dice de QUIÉN es el dinero (Alabanza),
--   aunque físicamente esté en el banco junto con todo lo demás.
-- · El encargado de una venta ve solo esa venta (no la caja completa).

-- ---------- ¿Quién ve qué caja / venta? ----------
-- Versiones por columnas (para las políticas de select: una fila recién insertada todavía no se ve por id).
create or replace function public.wf_lidero_grupo_caja(p_ministerio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.wf_finanzas_activas() and (
    public.wf_veo_finanzas()
    or (p_ministerio is not null and exists (select 1 from public.ministerios m
        where m.id = p_ministerio and m.iglesia_id = public.mi_iglesia_id() and m.lider_id = auth.uid()))
  )
$$;
create or replace function public.wf_lidero_caja(p_caja uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.wf_finanzas_activas() and exists (
    select 1 from public.finanzas_cajas c
    where c.id = p_caja and c.iglesia_id = public.mi_iglesia_id() and (
      public.wf_veo_finanzas()
      or exists (select 1 from public.ministerios m where m.id = c.ministerio_id and m.lider_id = auth.uid())
    )
  )
$$;

create table if not exists public.finanzas_ventas (
  id uuid primary key default gen_random_uuid(),
  iglesia_id uuid not null default public.mi_iglesia_id() references public.iglesias(id) on delete cascade,
  caja_id uuid not null references public.finanzas_cajas(id) on delete restrict,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 80),
  precio numeric(14,2) check (precio is null or precio > 0),
  encargado_id uuid references public.usuarios(id) on delete set null,
  estado text not null default 'abierta' check (estado in ('abierta', 'cerrada')),
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now()
);
create index if not exists finanzas_ventas_iglesia on public.finanzas_ventas (iglesia_id, creado_en desc);

create or replace function public.wf_veo_venta(p_venta uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.finanzas_ventas v
    where v.id = p_venta and v.iglesia_id = public.mi_iglesia_id() and public.wf_finanzas_activas()
      and (public.wf_lidero_caja(v.caja_id) or v.encargado_id = auth.uid())
  )
$$;

-- ---------- Cajas y movimientos: ahora también el líder del grupo (solo su caja) ----------
drop policy if exists finanzas_cajas_todo on public.finanzas_cajas;
drop policy if exists finanzas_cajas_ver on public.finanzas_cajas;
create policy finanzas_cajas_ver on public.finanzas_cajas for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and (public.wf_lidero_grupo_caja(ministerio_id)
    or exists (select 1 from public.finanzas_ventas v where v.caja_id = finanzas_cajas.id and v.encargado_id = auth.uid())));
drop policy if exists finanzas_cajas_crear on public.finanzas_cajas;
create policy finanzas_cajas_crear on public.finanzas_cajas for insert to authenticated
  with check (iglesia_id = public.mi_iglesia_id() and public.wf_veo_finanzas());
drop policy if exists finanzas_cajas_editar on public.finanzas_cajas;
create policy finanzas_cajas_editar on public.finanzas_cajas for update to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_veo_finanzas())
  with check (iglesia_id = public.mi_iglesia_id() and public.wf_veo_finanzas());

drop policy if exists finanzas_mov_ver on public.finanzas_movimientos;
create policy finanzas_mov_ver on public.finanzas_movimientos for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_lidero_caja(caja_id));
drop policy if exists finanzas_mov_crear on public.finanzas_movimientos;
create policy finanzas_mov_crear on public.finanzas_movimientos for insert to authenticated
  with check (iglesia_id = public.mi_iglesia_id() and public.wf_lidero_caja(caja_id)
    and creado_por = auth.uid() and anulado_en is null and conteo_id is null);

create or replace function public.finanzas_anular_movimiento(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_caja uuid;
begin
  select caja_id into v_caja from public.finanzas_movimientos where id = p_id and iglesia_id = public.mi_iglesia_id();
  if v_caja is null or not public.wf_lidero_caja(v_caja) then perform public.wf_sin_permiso('anular movimientos'); end if;
  if char_length(btrim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribe por qué se anula'; end if;
  update public.finanzas_movimientos
     set anulado_en = now(), anulado_por = auth.uid(), motivo_anulacion = left(btrim(p_motivo), 200)
   where id = p_id and anulado_en is null and conteo_id is null;
  if not found then raise exception 'Ese movimiento ya no se puede anular'; end if;
  update public.finanzas_entregas set anulada_en = now(), anulada_por = auth.uid(), motivo_anulacion = left(btrim(p_motivo), 200)
   where movimiento_id = p_id and anulada_en is null;
end $$;

-- ---------- Ventas, hermanos y entregas ----------
alter table public.finanzas_ventas enable row level security;
drop policy if exists finanzas_ventas_ver on public.finanzas_ventas;
create policy finanzas_ventas_ver on public.finanzas_ventas for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_finanzas_activas()
    and (public.wf_lidero_caja(caja_id) or encargado_id = auth.uid()));
drop policy if exists finanzas_ventas_crear on public.finanzas_ventas;
create policy finanzas_ventas_crear on public.finanzas_ventas for insert to authenticated
  with check (iglesia_id = public.mi_iglesia_id() and public.wf_lidero_caja(caja_id)
    and (encargado_id is null or exists (select 1 from public.usuarios u where u.id = encargado_id and u.iglesia_id = public.mi_iglesia_id())));
drop policy if exists finanzas_ventas_editar on public.finanzas_ventas;
create policy finanzas_ventas_editar on public.finanzas_ventas for update to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_lidero_caja(caja_id))
  with check (iglesia_id = public.mi_iglesia_id() and public.wf_lidero_caja(caja_id)
    and (encargado_id is null or exists (select 1 from public.usuarios u where u.id = encargado_id and u.iglesia_id = public.mi_iglesia_id())));
grant select, insert, update on public.finanzas_ventas to authenticated;

create table if not exists public.finanzas_venta_hermanos (
  id uuid primary key default gen_random_uuid(),
  iglesia_id uuid not null default public.mi_iglesia_id() references public.iglesias(id) on delete cascade,
  venta_id uuid not null references public.finanzas_ventas(id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 80),
  usuario_id uuid references public.usuarios(id) on delete set null,
  cantidad numeric(10,2) not null default 0 check (cantidad >= 0),
  creado_en timestamptz not null default now()
);
create index if not exists finanzas_venta_hermanos_venta on public.finanzas_venta_hermanos (venta_id);
alter table public.finanzas_venta_hermanos enable row level security;
drop policy if exists finanzas_hermanos_todo on public.finanzas_venta_hermanos;
create policy finanzas_hermanos_todo on public.finanzas_venta_hermanos for all to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_veo_venta(venta_id))
  with check (iglesia_id = public.mi_iglesia_id() and public.wf_veo_venta(venta_id));
grant select, insert, update, delete on public.finanzas_venta_hermanos to authenticated;

create table if not exists public.finanzas_entregas (
  id uuid primary key default gen_random_uuid(),
  iglesia_id uuid not null default public.mi_iglesia_id() references public.iglesias(id) on delete cascade,
  numero int,
  tipo text not null check (tipo in ('hermano', 'tesorero')),
  venta_id uuid references public.finanzas_ventas(id) on delete restrict,
  hermano_id uuid references public.finanzas_venta_hermanos(id) on delete restrict,
  caja_id uuid not null references public.finanzas_cajas(id) on delete restrict,
  monto numeric(14,2) not null check (monto > 0 and monto < 1000000000),
  de_nombre text not null check (char_length(de_nombre) <= 80),
  para_nombre text not null check (char_length(para_nombre) <= 80),
  firmo text not null check (char_length(firmo) <= 80),
  firma text not null check (char_length(firma) between 1 and 200000),
  nota text not null default '' check (char_length(nota) <= 300),
  movimiento_id uuid references public.finanzas_movimientos(id) on delete restrict,
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now(),
  anulada_en timestamptz,
  anulada_por uuid,
  motivo_anulacion text check (char_length(motivo_anulacion) <= 200),
  unique (iglesia_id, numero)
);
create index if not exists finanzas_entregas_venta on public.finanzas_entregas (venta_id);
create index if not exists finanzas_entregas_caja on public.finanzas_entregas (caja_id);

create or replace function public.wf_numero_entrega() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('finanzas_ent_' || new.iglesia_id::text));
  select coalesce(max(e.numero), 0) + 1 into new.numero from public.finanzas_entregas e where e.iglesia_id = new.iglesia_id;
  return new;
end $$;
drop trigger if exists wf_numero_entrega on public.finanzas_entregas;
create trigger wf_numero_entrega before insert on public.finanzas_entregas
  for each row execute function public.wf_numero_entrega();

alter table public.finanzas_entregas enable row level security;
drop policy if exists finanzas_entregas_ver on public.finanzas_entregas;
create policy finanzas_entregas_ver on public.finanzas_entregas for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and (public.wf_lidero_caja(caja_id) or (venta_id is not null and public.wf_veo_venta(venta_id))));
-- Sin insert/update/delete directos: se anotan con las funciones de abajo.
grant select on public.finanzas_entregas to authenticated;

-- El hermano le entrega dinero al encargado: firma en el teléfono del encargado y entra a la caja del grupo.
create or replace function public.finanzas_recibir_de_hermano(p_venta uuid, p_hermano uuid, p_monto numeric, p_firma text, p_nota text default '')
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
  select nombre into v_yo from public.usuarios where id = auth.uid();
  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
  values (v.iglesia_id, v.caja_id, 'ingreso', round(p_monto, 2), left(v.nombre, 60),
    left('Entregó ' || h.nombre || ' · recibió ' || coalesce(v_yo, ''), 300), auth.uid())
  returning id into v_mov;
  insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, hermano_id, caja_id, monto, de_nombre, para_nombre, firmo, firma, nota, movimiento_id)
  values (v.iglesia_id, 'hermano', v.id, h.id, v.caja_id, round(p_monto, 2), h.nombre, coalesce(v_yo, ''), h.nombre, p_firma, left(coalesce(p_nota, ''), 300), v_mov)
  returning * into e;
  return e;
end $$;

-- El encargado (o el líder) le entrega lo juntado al tesorero: firma quien recibe. No cambia de caja.
create or replace function public.finanzas_entregar_tesorero(p_caja uuid, p_venta uuid, p_monto numeric, p_recibe text, p_firma text, p_nota text default '')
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
  select nombre into v_yo from public.usuarios where id = auth.uid();
  insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, caja_id, monto, de_nombre, para_nombre, firmo, firma, nota)
  values (public.mi_iglesia_id(), 'tesorero', p_venta, v_caja, round(p_monto, 2), coalesce(v_yo, ''), left(btrim(p_recibe), 80), left(btrim(p_recibe), 80), p_firma, left(coalesce(p_nota, ''), 300))
  returning * into e;
  return e;
end $$;

create or replace function public.finanzas_anular_entrega(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare e public.finanzas_entregas;
begin
  select * into e from public.finanzas_entregas where id = p_id and iglesia_id = public.mi_iglesia_id();
  if not found or not public.wf_lidero_caja(e.caja_id) then perform public.wf_sin_permiso('anular entregas'); end if;
  if char_length(btrim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribe por qué se anula'; end if;
  if e.anulada_en is not null then raise exception 'Esa entrega ya está anulada'; end if;
  update public.finanzas_entregas set anulada_en = now(), anulada_por = auth.uid(), motivo_anulacion = left(btrim(p_motivo), 200) where id = p_id;
  if e.movimiento_id is not null then
    update public.finanzas_movimientos set anulado_en = now(), anulado_por = auth.uid(), motivo_anulacion = left(btrim(p_motivo), 200)
     where id = e.movimiento_id and anulado_en is null;
  end if;
end $$;

-- Estado: además de "veo" (todo), "parcial" = líder de un grupo con caja o encargado de una venta abierta.
drop function if exists public.finanzas_estado();
create or replace function public.finanzas_estado()
returns table (activo boolean, veo boolean, doy_acceso boolean, fundador uuid, moneda text, parcial boolean)
language sql stable security definer set search_path = public as $$
  select public.wf_finanzas_activas(), public.wf_veo_finanzas(), public.wf_doy_acceso_finanzas(),
    case when public.wf_veo_finanzas() then public.wf_fundador_iglesia(public.mi_iglesia_id()) end,
    coalesce((select c.moneda from public.finanzas_config c where c.iglesia_id = public.mi_iglesia_id()), 'Q'),
    public.wf_finanzas_activas() and not public.wf_veo_finanzas() and (
      exists (select 1 from public.finanzas_cajas c join public.ministerios m on m.id = c.ministerio_id
              where c.iglesia_id = public.mi_iglesia_id() and not c.archivada and m.lider_id = auth.uid())
      or exists (select 1 from public.finanzas_ventas v where v.iglesia_id = public.mi_iglesia_id() and v.estado = 'abierta' and v.encargado_id = auth.uid())
    )
$$;

revoke execute on function public.finanzas_estado(), public.finanzas_recibir_de_hermano(uuid, uuid, numeric, text, text),
  public.finanzas_entregar_tesorero(uuid, uuid, numeric, text, text, text), public.finanzas_anular_entrega(uuid, text) from public, anon;
grant execute on function public.finanzas_estado(), public.finanzas_recibir_de_hermano(uuid, uuid, numeric, text, text),
  public.finanzas_entregar_tesorero(uuid, uuid, numeric, text, text, text), public.finanzas_anular_entrega(uuid, text) to authenticated;
