-- Venta por pedidos (Eldin, 2026-12-16). Ver 20261216000200_finanzas_ventas.sql y 20261216000300_finanzas_venta_mesa.sql.
-- Tercer tipo de venta (modo 'pedidos'): se hacen almuerzos/tamales por encargo. Productos con precio (como la mesa),
-- cada pedido (cliente, qué pide) se anota en la app, se marca Entregado y Pagado (quién cobró). Quien cobró le entrega
-- el dinero a la encargada firmando (finanzas_recibir_de_hermano, como siempre) y ahí entra a la caja del grupo.
-- Solo la encargada y sus AYUDANTES (miembros con la app que ella elige) ven y anotan pedidos.

alter table public.finanzas_ventas add column if not exists ayudantes uuid[] not null default '{}';
alter table public.finanzas_ventas drop constraint if exists finanzas_ventas_modo_check;
alter table public.finanzas_ventas add constraint finanzas_ventas_modo_check check (modo in ('hermanos', 'mesa', 'pedidos'));
alter table public.finanzas_ventas drop constraint if exists finanzas_ventas_ayudantes_check;
alter table public.finanzas_ventas add constraint finanzas_ventas_ayudantes_check check (cardinality(ayudantes) <= 30);

create or replace function public.wf_veo_venta(p_venta uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.finanzas_ventas v
    where v.id = p_venta and v.iglesia_id = public.mi_iglesia_id() and public.wf_finanzas_activas()
      and (public.wf_lidero_caja(v.caja_id) or v.encargado_id = auth.uid() or auth.uid() = any(v.ayudantes))
  )
$$;

drop policy if exists finanzas_ventas_ver on public.finanzas_ventas;
create policy finanzas_ventas_ver on public.finanzas_ventas for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_finanzas_activas()
    and (public.wf_lidero_caja(caja_id) or encargado_id = auth.uid() or auth.uid() = any(ayudantes)));

-- La encargada (o el líder) elige a sus ayudantes. Solo miembros de la misma iglesia.
create or replace function public.finanzas_venta_ayudantes(p_venta uuid, p_ayudantes uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare v public.finanzas_ventas;
begin
  select * into v from public.finanzas_ventas where id = p_venta and iglesia_id = public.mi_iglesia_id();
  if not found or not (public.wf_lidero_caja(v.caja_id) or v.encargado_id = auth.uid()) then perform public.wf_sin_permiso('elegir ayudantes'); end if;
  if exists (select 1 from unnest(coalesce(p_ayudantes, '{}')) a where not exists (select 1 from public.usuarios u where u.id = a and u.iglesia_id = v.iglesia_id)) then
    raise exception 'Ese ayudante no es de tu iglesia';
  end if;
  update public.finanzas_ventas set ayudantes = coalesce((select array_agg(distinct a) from unnest(p_ayudantes) a), '{}') where id = p_venta;
end $$;

create table if not exists public.finanzas_pedidos (
  id uuid primary key default gen_random_uuid(),
  iglesia_id uuid not null default public.mi_iglesia_id() references public.iglesias(id) on delete cascade,
  venta_id uuid not null references public.finanzas_ventas(id) on delete cascade,
  cliente text not null check (char_length(btrim(cliente)) between 1 and 80),
  telefono text not null default '' check (char_length(telefono) <= 30),
  lineas jsonb not null default '{}'::jsonb check (jsonb_typeof(lineas) = 'object'),
  total numeric(14,2) not null default 0,
  nota text not null default '' check (char_length(nota) <= 200),
  entrega_id uuid references public.finanzas_venta_hermanos(id) on delete set null, -- a quién le toca llevarlo
  entregado_en timestamptz,
  pagado_en timestamptz,
  cobro_id uuid references public.finanzas_venta_hermanos(id) on delete restrict,  -- quién cobró
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now(),
  anulado_en timestamptz,
  check (pagado_en is null or cobro_id is not null)
);
create index if not exists finanzas_pedidos_venta on public.finanzas_pedidos (venta_id, creado_en);

-- El total lo calcula la base con los precios de la venta (nadie lo cambia a mano). Un pedido pagado ya no
-- cambia de productos y solo el líder lo vuelve a "no pagado"; no se anula un pedido pagado.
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
  select coalesce(sum((l.value)::int * (p->>'precio')::numeric), 0) into new.total
    from jsonb_each_text(new.lineas) l join jsonb_array_elements(v.productos) p on p->>'id' = l.key;
  return new;
end $$;
drop trigger if exists wf_pedido_revisar on public.finanzas_pedidos;
create trigger wf_pedido_revisar before insert or update on public.finanzas_pedidos
  for each row execute function public.wf_pedido_revisar();

alter table public.finanzas_pedidos enable row level security;
drop policy if exists finanzas_pedidos_ver on public.finanzas_pedidos;
create policy finanzas_pedidos_ver on public.finanzas_pedidos for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_veo_venta(venta_id));
drop policy if exists finanzas_pedidos_crear on public.finanzas_pedidos;
create policy finanzas_pedidos_crear on public.finanzas_pedidos for insert to authenticated
  with check (iglesia_id = public.mi_iglesia_id() and public.wf_veo_venta(venta_id) and anulado_en is null);
drop policy if exists finanzas_pedidos_editar on public.finanzas_pedidos;
create policy finanzas_pedidos_editar on public.finanzas_pedidos for update to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_veo_venta(venta_id))
  with check (iglesia_id = public.mi_iglesia_id() and public.wf_veo_venta(venta_id));
-- Sin delete: un pedido que no va se anula (queda el registro).
grant select, insert, update on public.finanzas_pedidos to authenticated;

-- Estado: "parcial" también para los ayudantes de una venta abierta.
create or replace function public.finanzas_estado()
returns table (activo boolean, veo boolean, doy_acceso boolean, fundador uuid, moneda text, parcial boolean)
language sql stable security definer set search_path = public as $$
  select public.wf_finanzas_activas(), public.wf_veo_finanzas(), public.wf_doy_acceso_finanzas(),
    case when public.wf_veo_finanzas() then public.wf_fundador_iglesia(public.mi_iglesia_id()) end,
    coalesce((select c.moneda from public.finanzas_config c where c.iglesia_id = public.mi_iglesia_id()), 'Q'),
    public.wf_finanzas_activas() and not public.wf_veo_finanzas() and (
      exists (select 1 from public.finanzas_cajas c join public.ministerios m on m.id = c.ministerio_id
              where c.iglesia_id = public.mi_iglesia_id() and not c.archivada and m.lider_id = auth.uid())
      or exists (select 1 from public.finanzas_ventas v where v.iglesia_id = public.mi_iglesia_id() and v.estado = 'abierta'
                 and (v.encargado_id = auth.uid() or auth.uid() = any(v.ayudantes)))
    )
$$;

revoke execute on function public.finanzas_venta_ayudantes(uuid, uuid[]) from public, anon;
grant execute on function public.finanzas_venta_ayudantes(uuid, uuid[]) to authenticated;
