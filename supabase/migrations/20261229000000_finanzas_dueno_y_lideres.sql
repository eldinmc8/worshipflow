-- Finanzas: dueño fijo y líderes de grupos con caja (Eldin, 2026-12-29: "arreglemos esos huecos").
--
-- 1) Dueño de Finanzas. Antes el "fundador" se calculaba cada vez (el admin activo más antiguo). Cualquier admin podía
--    volverse ese fundador cambiando su fecha de ingreso, o desactivando o bajando de rol al pastor, y así ver todos los
--    números y dar acceso. Ahora el dueño queda guardado en finanzas_config.dueno_id:
--    · Se pone solo al prender Finanzas (el fundador de ese momento) y las iglesias que ya la tienen lo heredan hoy.
--    · Ya no cambia porque cambien fechas, estados o roles de otros. Si el dueño queda inactivo, nadie toma su lugar
--      solo: lo cambia el mismo dueño (finanzas_cambiar_dueno) o el super admin.
--    · El dueño ve todo y da acceso aunque deje de ser admin (mientras esté activo).
--    finanzas_estado().fundador sigue llamándose igual (la app no cambia), pero ahora devuelve al dueño.
--
-- 2) Líder de un grupo con caja. Quien tenía "Gestionar grupos" podía ponerse de líder de un grupo con caja y manejar esa
--    caja (sacar dinero, anular). Ahora el líder de un grupo con caja (sin archivar) solo lo cambia quien ve Finanzas
--    completas, o el super admin. Grupos sin caja: igual que antes.

-- ---------- 1) Dueño de Finanzas ----------
alter table public.finanzas_config add column if not exists dueno_id uuid references public.usuarios(id) on delete set null;

update public.finanzas_config c set dueno_id = public.wf_fundador_iglesia(c.iglesia_id) where c.dueno_id is null;

-- Al crear la configuración o al prender Finanzas sin dueño: el fundador de ese momento. En cualquier otro cambio (moneda,
-- diezmo) no se toca, para que un dueño borrado no lo reemplace el admin más antiguo sin que nadie lo decida.
create or replace function public.wf_finanzas_config_dueno() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.dueno_id is null and new.activo and (tg_op = 'INSERT' or not old.activo) then
    new.dueno_id := public.wf_fundador_iglesia(new.iglesia_id);
  end if;
  if new.dueno_id is not null and not exists (select 1 from public.usuarios u where u.id = new.dueno_id and u.iglesia_id = new.iglesia_id) then
    raise exception 'El dueño de Finanzas tiene que ser de la misma iglesia';
  end if;
  return new;
end $$;
drop trigger if exists wf_finanzas_config_dueno on public.finanzas_config;
create trigger wf_finanzas_config_dueno before insert or update on public.finanzas_config
  for each row execute function public.wf_finanzas_config_dueno();

create or replace function public.wf_dueno_finanzas(p_iglesia uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select c.dueno_id from public.finanzas_config c where c.iglesia_id = p_iglesia
$$;

create or replace function public.wf_veo_finanzas() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.wf_finanzas_activas() and exists (
    select 1 from public.usuarios u
    where u.id = auth.uid() and coalesce(u.estado, 'activo') = 'activo' and (
      u.id = public.wf_dueno_finanzas(u.iglesia_id)
      or exists (select 1 from public.finanzas_acceso a where a.iglesia_id = u.iglesia_id and a.usuario_id = u.id)
    )
  )
$$;

create or replace function public.wf_doy_acceso_finanzas() returns boolean
language sql stable security definer set search_path = public as $$
  select public.wf_veo_finanzas() and exists (
    select 1 from public.usuarios u
    where u.id = auth.uid() and (u.rol = 'admin' or u.id = public.wf_dueno_finanzas(u.iglesia_id))
  )
$$;

-- Pasar Finanzas a otra persona (por ejemplo, cambió el pastor): el dueño de ahora o el super admin.
create or replace function public.finanzas_cambiar_dueno(p_usuario uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_iglesia uuid := public.mi_iglesia_id();
begin
  if not (public.soy_super_admin() or (public.wf_veo_finanzas() and auth.uid() = public.wf_dueno_finanzas(v_iglesia))) then
    perform public.wf_sin_permiso('cambiar al dueño de Finanzas');
  end if;
  if not exists (select 1 from public.usuarios u where u.id = p_usuario and u.iglesia_id = v_iglesia and coalesce(u.estado, 'activo') = 'activo') then
    raise exception 'Esa persona no es de tu iglesia';
  end if;
  update public.finanzas_config set dueno_id = p_usuario where iglesia_id = v_iglesia;
  if not found then raise exception 'Esta iglesia no tiene Finanzas'; end if;
end $$;

-- Igual que antes; solo "fundador" ahora es el dueño guardado.
create or replace function public.finanzas_estado()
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
      fundador := public.wf_dueno_finanzas(v_iglesia);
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

-- ---------- 2) Líder de un grupo con caja ----------
create or replace function public.wf_lider_con_caja() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or new.lider_id is not distinct from old.lider_id then return new; end if;
  if exists (select 1 from public.finanzas_cajas c where c.ministerio_id = old.id and not c.archivada)
     and exists (select 1 from public.finanzas_config f where f.iglesia_id = old.iglesia_id and f.activo)
     and not (public.wf_veo_finanzas() or public.soy_super_admin()) then
    raise exception 'Este grupo tiene caja: solo quien maneja las Finanzas de la iglesia puede cambiar su líder' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists wf_lider_con_caja on public.ministerios;
create trigger wf_lider_con_caja before update of lider_id on public.ministerios
  for each row execute function public.wf_lider_con_caja();

-- wf_dueno_finanzas es pieza interna (la usan las funciones de arriba): nadie la llama desde la app.
revoke execute on function public.wf_finanzas_config_dueno(), public.wf_lider_con_caja(), public.wf_dueno_finanzas(uuid) from public, anon, authenticated;
revoke execute on function public.finanzas_cambiar_dueno(uuid) from public, anon;
grant execute on function public.finanzas_cambiar_dueno(uuid) to authenticated;
notify pgrst, 'reload schema';
