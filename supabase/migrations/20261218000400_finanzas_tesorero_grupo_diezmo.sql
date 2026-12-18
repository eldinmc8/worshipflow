-- Finanzas (Eldin, 2026-12-18): tesorero de la caja de un grupo y diezmo de las ventas.
--
-- 1) Tesorero del grupo: el líder del grupo (o quien ve todo) elige a una persona para la caja de su grupo
--    (finanzas_cajas.tesorero_id). El líder y el tesorero ven y manejan esa caja igual; nadie más del grupo.
--    El líder sigue saliendo de Grupos (ministerios.lider_id): no se asigna dos veces.
-- 2) Diezmo de las ventas: cada iglesia dice una vez si da diezmo de sus ventas y de qué (de la ganancia o
--    de lo vendido) y qué porcentaje (finanzas_config.diezmo_ventas / diezmo_pct). Al pasar el diezmo de una
--    venta (finanzas_pagar_diezmo) sale de la caja de la venta (gasto) y entra a la Caja general (ingreso)
--    como "Diezmo de ventas", con dos firmas y recibo (entrega tipo 'diezmo').

-- ---------- 1) Tesorero del grupo ----------
alter table public.finanzas_cajas add column if not exists tesorero_id uuid references public.usuarios(id) on delete set null;

-- ¿Manejo esta caja? Quien ve todo, el líder del grupo de la caja o su tesorero.
create or replace function public.wf_lidero_caja(p_caja uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.wf_finanzas_activas() and exists (
    select 1 from public.finanzas_cajas c
    where c.id = p_caja and c.iglesia_id = public.mi_iglesia_id() and (
      public.wf_veo_finanzas()
      or c.tesorero_id = auth.uid()
      or exists (select 1 from public.ministerios m where m.id = c.ministerio_id and m.lider_id = auth.uid())
    )
  )
$$;

-- Por grupo: también el tesorero de una caja de ese grupo.
create or replace function public.wf_lidero_grupo_caja(p_ministerio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.wf_finanzas_activas() and (
    public.wf_veo_finanzas()
    or (p_ministerio is not null and exists (select 1 from public.ministerios m
        where m.id = p_ministerio and m.iglesia_id = public.mi_iglesia_id() and m.lider_id = auth.uid()))
    or (p_ministerio is not null and exists (select 1 from public.finanzas_cajas c
        where c.ministerio_id = p_ministerio and c.iglesia_id = public.mi_iglesia_id() and c.tesorero_id = auth.uid()))
  )
$$;

-- Ver la caja: el líder, el tesorero, las encargadas de ventas y quien tiene una venta en ella.
drop policy if exists finanzas_cajas_ver on public.finanzas_cajas;
create policy finanzas_cajas_ver on public.finanzas_cajas for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and (public.wf_lidero_grupo_caja(ministerio_id)
    or tesorero_id = auth.uid()
    or auth.uid() = any(vendedores)
    or exists (select 1 from public.finanzas_ventas v where v.caja_id = finanzas_cajas.id and (v.encargado_id = auth.uid() or auth.uid() = any(v.ayudantes)))));

-- Elegir (o quitar con null) el tesorero de una caja: quien ve todo o el líder del grupo (el tesorero no se reemplaza solo).
create or replace function public.finanzas_caja_tesorero(p_caja uuid, p_usuario uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c public.finanzas_cajas;
begin
  select * into c from public.finanzas_cajas where id = p_caja and iglesia_id = public.mi_iglesia_id();
  if not found or not public.wf_finanzas_activas() or not (public.wf_veo_finanzas()
     or exists (select 1 from public.ministerios m where m.id = c.ministerio_id and m.lider_id = auth.uid())) then
    perform public.wf_sin_permiso('elegir el tesorero de esta caja');
  end if;
  if c.tipo = 'ayuda' then raise exception 'Esta caja no lleva tesorero'; end if;
  if p_usuario is not null and not exists (select 1 from public.usuarios u where u.id = p_usuario and u.iglesia_id = c.iglesia_id) then
    raise exception 'Esa persona no es de tu iglesia';
  end if;
  update public.finanzas_cajas set tesorero_id = p_usuario where id = p_caja;
end $$;

-- La pestaña Finanzas también sale al tesorero de una caja.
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
                 where c.iglesia_id = public.mi_iglesia_id() and not c.archivada and (c.tesorero_id = auth.uid() or auth.uid() = any(c.vendedores)))
      or exists (select 1 from public.finanzas_ventas v where v.iglesia_id = public.mi_iglesia_id() and v.estado = 'abierta'
                 and (v.encargado_id = auth.uid() or auth.uid() = any(v.ayudantes)))
    )
$$;

-- ---------- 2) Diezmo de las ventas ----------
alter table public.finanzas_config add column if not exists diezmo_ventas text not null default 'no';
alter table public.finanzas_config drop constraint if exists finanzas_config_diezmo_ventas_check;
alter table public.finanzas_config add constraint finanzas_config_diezmo_ventas_check check (diezmo_ventas in ('no', 'ganancia', 'vendido'));
alter table public.finanzas_config add column if not exists diezmo_pct numeric(5,2) not null default 10;
alter table public.finanzas_config drop constraint if exists finanzas_config_diezmo_pct_check;
alter table public.finanzas_config add constraint finanzas_config_diezmo_pct_check check (diezmo_pct > 0 and diezmo_pct <= 100);

-- Cómo da diezmo la iglesia (lo ve cualquiera que maneje algo de Finanzas; no trae números).
create or replace function public.finanzas_diezmo() returns table (modo text, pct numeric)
language sql stable security definer set search_path = public as $$
  select coalesce(c.diezmo_ventas, 'no'), coalesce(c.diezmo_pct, 10)
    from (select 1) x left join public.finanzas_config c on c.iglesia_id = public.mi_iglesia_id()
   where public.wf_finanzas_activas()
$$;

create or replace function public.finanzas_poner_diezmo(p_modo text, p_pct numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.wf_veo_finanzas() then perform public.wf_sin_permiso('cambiar el diezmo de las ventas'); end if;
  if p_modo not in ('no', 'ganancia', 'vendido') then raise exception 'Elige de qué se da el diezmo'; end if;
  if coalesce(p_pct, 0) <= 0 or p_pct > 100 then raise exception 'El porcentaje debe ser entre 1 y 100'; end if;
  update public.finanzas_config set diezmo_ventas = p_modo, diezmo_pct = round(p_pct, 2) where iglesia_id = public.mi_iglesia_id();
end $$;

alter table public.finanzas_entregas drop constraint if exists finanzas_entregas_tipo_check;
alter table public.finanzas_entregas add constraint finanzas_entregas_tipo_check
  check (tipo in ('hermano', 'tesorero', 'mesa', 'inversion', 'devolucion', 'reembolso', 'diezmo'));
-- El diezmo mueve dos cajas: movimiento_id = gasto en la caja de la venta, movimiento2_id = ingreso en la Caja general.
alter table public.finanzas_entregas add column if not exists movimiento2_id uuid references public.finanzas_movimientos(id) on delete restrict;

-- Pasar el diezmo de una venta a la Caja general. firma = quien entrega (yo), firma2 = quien recibe (p_recibe).
create or replace function public.finanzas_pagar_diezmo(p_venta uuid, p_monto numeric, p_recibe text,
  p_firma text, p_firma2 text, p_nota text default '')
returns public.finanzas_entregas
language plpgsql security definer set search_path = public as $$
declare
  v public.finanzas_ventas;
  v_general uuid;
  v_yo text;
  v_gasto uuid;
  v_ingreso uuid;
  e public.finanzas_entregas;
begin
  select * into v from public.finanzas_ventas where id = p_venta and iglesia_id = public.mi_iglesia_id() for update;
  if not found or not public.wf_lidero_caja(v.caja_id) then perform public.wf_sin_permiso('pasar el diezmo de esta venta'); end if;
  if coalesce(p_monto, 0) <= 0 then raise exception 'Escribe cuánto es el diezmo'; end if;
  if char_length(btrim(coalesce(p_recibe, ''))) = 0 then raise exception 'Escribe quién recibe el diezmo'; end if;
  if coalesce(p_firma, '') = '' then raise exception 'Falta la firma de quien entrega'; end if;
  if coalesce(p_firma2, '') = '' then raise exception 'Falta la firma de quien recibe'; end if;
  select id into v_general from public.finanzas_cajas
   where iglesia_id = v.iglesia_id and tipo = 'general' and not archivada order by creado_en limit 1;
  if v_general is null then raise exception 'La iglesia todavía no tiene Caja general'; end if;
  if v_general = v.caja_id then raise exception 'Esta venta ya es de la Caja general'; end if;
  select nombre into v_yo from public.usuarios where id = auth.uid();
  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
  values (v.iglesia_id, v.caja_id, 'gasto', round(p_monto, 2), 'Diezmo de ventas',
    left('Diezmo de ' || v.nombre || ' · a la Caja general · recibió ' || btrim(p_recibe), 300), auth.uid())
  returning id into v_gasto;
  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, nota, creado_por)
  values (v.iglesia_id, v_general, 'ingreso', round(p_monto, 2), 'Diezmo de ventas',
    left('Diezmo de ' || v.nombre || ' · entregó ' || coalesce(v_yo, ''), 300), auth.uid())
  returning id into v_ingreso;
  insert into public.finanzas_entregas (iglesia_id, tipo, venta_id, caja_id, origen_caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota, movimiento_id, movimiento2_id)
  values (v.iglesia_id, 'diezmo', v.id, v.caja_id, v_general, round(p_monto, 2), coalesce(v_yo, ''), left(btrim(p_recibe), 80),
    coalesce(v_yo, ''), p_firma, p_firma2, left(coalesce(p_nota, ''), 300), v_gasto, v_ingreso)
  returning * into e;
  return e;
end $$;

-- Anular una entrega anula también su segundo movimiento (el ingreso del diezmo en la Caja general).
create or replace function public.finanzas_anular_entrega(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare e public.finanzas_entregas;
begin
  select * into e from public.finanzas_entregas where id = p_id and iglesia_id = public.mi_iglesia_id();
  if not found or not public.wf_lidero_caja(e.caja_id) then perform public.wf_sin_permiso('anular entregas'); end if;
  if char_length(btrim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribe por qué se anula'; end if;
  if e.anulada_en is not null then raise exception 'Esa entrega ya está anulada'; end if;
  update public.finanzas_entregas set anulada_en = now(), anulada_por = auth.uid(), motivo_anulacion = left(btrim(p_motivo), 200) where id = p_id;
  update public.finanzas_movimientos set anulado_en = now(), anulado_por = auth.uid(), motivo_anulacion = left(btrim(p_motivo), 200)
   where id in (e.movimiento_id, e.movimiento2_id) and anulado_en is null;
end $$;

revoke execute on function public.finanzas_caja_tesorero(uuid, uuid), public.finanzas_diezmo(), public.finanzas_poner_diezmo(text, numeric),
  public.finanzas_pagar_diezmo(uuid, numeric, text, text, text, text) from public, anon;
grant execute on function public.finanzas_caja_tesorero(uuid, uuid), public.finanzas_diezmo(), public.finanzas_poner_diezmo(text, numeric),
  public.finanzas_pagar_diezmo(uuid, numeric, text, text, text, text) to authenticated;
