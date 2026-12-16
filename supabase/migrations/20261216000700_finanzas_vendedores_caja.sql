-- Finanzas: encargadas de ventas por caja (Eldin, 2026-12-16).
-- Cada caja tiene una lista "Pueden crear ventas" (vendedores). Quien está en esa lista crea sus propias
-- ventas en esa caja (dentro o fuera del culto), las maneja y las cierra, y ve solo esas ventas: no ve
-- los movimientos ni el saldo de la caja. El dinero sigue entrando a la caja con recibo.
-- La lista la ponen quien ve todo o el líder del grupo de esa caja (finanzas_caja_vendedores).

alter table public.finanzas_cajas add column if not exists vendedores uuid[] not null default '{}';
alter table public.finanzas_cajas drop constraint if exists finanzas_cajas_vendedores_check;
alter table public.finanzas_cajas add constraint finanzas_cajas_vendedores_check check (cardinality(vendedores) <= 30);

-- ¿Estoy en la lista de esta caja?
create or replace function public.wf_vendo_en_caja(p_caja uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.finanzas_cajas c
    where c.id = p_caja and c.iglesia_id = public.mi_iglesia_id() and not c.archivada
      and public.wf_finanzas_activas() and auth.uid() = any(c.vendedores)
  )
$$;
revoke execute on function public.wf_vendo_en_caja(uuid) from public, anon;
grant execute on function public.wf_vendo_en_caja(uuid) to authenticated;

-- Poner la lista. Solo miembros de la misma iglesia.
create or replace function public.finanzas_caja_vendedores(p_caja uuid, p_vendedores uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare v_iglesia uuid;
begin
  select iglesia_id into v_iglesia from public.finanzas_cajas where id = p_caja and iglesia_id = public.mi_iglesia_id();
  if v_iglesia is null or not public.wf_lidero_caja(p_caja) then perform public.wf_sin_permiso('elegir quién crea ventas'); end if;
  if exists (select 1 from unnest(coalesce(p_vendedores, '{}')) a where not exists (select 1 from public.usuarios u where u.id = a and u.iglesia_id = v_iglesia)) then
    raise exception 'Esa persona no es de tu iglesia';
  end if;
  update public.finanzas_cajas set vendedores = coalesce((select array_agg(distinct a) from unnest(p_vendedores) a), '{}') where id = p_caja;
end $$;
revoke execute on function public.finanzas_caja_vendedores(uuid, uuid[]) from public, anon;
grant execute on function public.finanzas_caja_vendedores(uuid, uuid[]) to authenticated;

-- Ver la caja (solo su nombre; los movimientos siguen siendo del líder y de quien ve todo).
drop policy if exists finanzas_cajas_ver on public.finanzas_cajas;
create policy finanzas_cajas_ver on public.finanzas_cajas for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and (public.wf_lidero_grupo_caja(ministerio_id)
    or auth.uid() = any(vendedores)
    or exists (select 1 from public.finanzas_ventas v where v.caja_id = finanzas_cajas.id and (v.encargado_id = auth.uid() or auth.uid() = any(v.ayudantes)))));

-- Una venta la ve también quien la creó.
create or replace function public.wf_veo_venta(p_venta uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.finanzas_ventas v
    where v.id = p_venta and v.iglesia_id = public.mi_iglesia_id() and public.wf_finanzas_activas()
      and (public.wf_lidero_caja(v.caja_id) or v.encargado_id = auth.uid() or auth.uid() = any(v.ayudantes) or v.creado_por = auth.uid())
  )
$$;

drop policy if exists finanzas_ventas_ver on public.finanzas_ventas;
create policy finanzas_ventas_ver on public.finanzas_ventas for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_finanzas_activas()
    and (public.wf_lidero_caja(caja_id) or encargado_id = auth.uid() or auth.uid() = any(ayudantes) or creado_por = auth.uid()));

-- Crear: el líder / quien ve todo, o alguien de la lista de esa caja (queda como quien la creó).
drop policy if exists finanzas_ventas_crear on public.finanzas_ventas;
create policy finanzas_ventas_crear on public.finanzas_ventas for insert to authenticated
  with check (iglesia_id = public.mi_iglesia_id()
    and (public.wf_lidero_caja(caja_id) or (public.wf_vendo_en_caja(caja_id) and creado_por = auth.uid()))
    and (encargado_id is null or exists (select 1 from public.usuarios u where u.id = encargado_id and u.iglesia_id = public.mi_iglesia_id())));

-- Editar (cerrar, volver a abrir, productos): el líder o quien la creó mientras siga en la lista.
drop policy if exists finanzas_ventas_editar on public.finanzas_ventas;
create policy finanzas_ventas_editar on public.finanzas_ventas for update to authenticated
  using (iglesia_id = public.mi_iglesia_id()
    and (public.wf_lidero_caja(caja_id) or (creado_por = auth.uid() and public.wf_vendo_en_caja(caja_id))))
  with check (iglesia_id = public.mi_iglesia_id()
    and (public.wf_lidero_caja(caja_id) or (creado_por = auth.uid() and public.wf_vendo_en_caja(caja_id)))
    and (encargado_id is null or exists (select 1 from public.usuarios u where u.id = encargado_id and u.iglesia_id = public.mi_iglesia_id())));

-- Ayudantes: también quien creó la venta.
create or replace function public.finanzas_venta_ayudantes(p_venta uuid, p_ayudantes uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare v public.finanzas_ventas;
begin
  select * into v from public.finanzas_ventas where id = p_venta and iglesia_id = public.mi_iglesia_id();
  if not found or not (public.wf_lidero_caja(v.caja_id) or v.encargado_id = auth.uid() or v.creado_por = auth.uid()) then perform public.wf_sin_permiso('elegir ayudantes'); end if;
  if exists (select 1 from unnest(coalesce(p_ayudantes, '{}')) a where not exists (select 1 from public.usuarios u where u.id = a and u.iglesia_id = v.iglesia_id)) then
    raise exception 'Ese ayudante no es de tu iglesia';
  end if;
  update public.finanzas_ventas set ayudantes = coalesce((select array_agg(distinct a) from unnest(p_ayudantes) a), '{}') where id = p_venta;
end $$;

-- La pestaña Finanzas también sale a quien está en la lista de alguna caja.
create or replace function public.finanzas_estado()
returns table (activo boolean, veo boolean, doy_acceso boolean, fundador uuid, moneda text, parcial boolean)
language sql stable security definer set search_path = public as $$
  select public.wf_finanzas_activas(), public.wf_veo_finanzas(), public.wf_doy_acceso_finanzas(),
    case when public.wf_veo_finanzas() then public.wf_fundador_iglesia(public.mi_iglesia_id()) end,
    coalesce((select c.moneda from public.finanzas_config c where c.iglesia_id = public.mi_iglesia_id()), 'Q'),
    public.wf_finanzas_activas() and not public.wf_veo_finanzas() and (
      exists (select 1 from public.finanzas_cajas c join public.ministerios m on m.id = c.ministerio_id
              where c.iglesia_id = public.mi_iglesia_id() and not c.archivada and m.lider_id = auth.uid())
      or exists (select 1 from public.finanzas_cajas c
                 where c.iglesia_id = public.mi_iglesia_id() and not c.archivada and auth.uid() = any(c.vendedores))
      or exists (select 1 from public.finanzas_ventas v where v.iglesia_id = public.mi_iglesia_id() and v.estado = 'abierta'
                 and (v.encargado_id = auth.uid() or auth.uid() = any(v.ayudantes)))
    )
$$;
