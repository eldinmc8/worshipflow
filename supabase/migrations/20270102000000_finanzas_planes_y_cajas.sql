-- Finanzas para las iglesias en Crecimiento e Iglesia, que el administrador principal la encienda desde la app,
-- y cajas que no quedan en negativo (Eldin, 2027-01-02: "lo vamos a dejar únicamente para las iglesias con planes de
-- crecimiento e iglesia" y "arreglemos lo de las cajas").
-- Antes: Finanzas solo se veía si el super admin ponía finanzas_config.activo a mano, sin revisar el plan; y
-- finanzas_dar_dinero y un gasto anotado desde la app no revisaban cuánto había en la caja (pasar_entre_cajas sí).
-- Lo ya guardado no se toca: si una iglesia baja de plan, sus finanzas se esconden y vuelven al subir.

-- ¿El plan de esta iglesia trae Finanzas? (plan efectivo: un plan vencido cuenta como Gratis)
create or replace function public.wf_plan_finanzas(p_iglesia uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select public.wf_plan_efectivo(i.id) in ('crecimiento', 'iglesia') from public.iglesias i where i.id = p_iglesia), false)
$$;

-- Finanzas prendida = encendida en finanzas_config Y con un plan que la trae. Lo usan wf_veo_finanzas, finanzas_estado
-- y las políticas de ventas y entregas.
create or replace function public.wf_finanzas_activas()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.finanzas_config c where c.iglesia_id = public.mi_iglesia_id() and c.activo)
    and public.wf_plan_finanzas(public.mi_iglesia_id())
$$;

-- Para Ajustes → Finanzas (solo administradores): si el plan la trae, si ya está encendida, quién la lleva y si soy yo.
-- La enciende el dueño de Finanzas: el que ya quedó guardado o, si nunca se encendió, el administrador activo más antiguo.
create or replace function public.finanzas_plan_estado()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_ig uuid := public.mi_iglesia_id(); v_activo boolean; v_dueno uuid;
begin
  if v_ig is null or not exists (select 1 from public.usuarios u where u.id = auth.uid() and u.iglesia_id = v_ig
      and u.rol = 'admin' and coalesce(u.estado, 'activo') = 'activo') then
    return null;
  end if;
  select c.activo, c.dueno_id into v_activo, v_dueno from public.finanzas_config c where c.iglesia_id = v_ig;
  v_dueno := coalesce(v_dueno, public.wf_fundador_iglesia(v_ig));
  return jsonb_build_object(
    'plan_ok', public.wf_plan_finanzas(v_ig),
    'encendida', coalesce(v_activo, false),
    'puedo_encender', v_dueno = auth.uid(),
    'dueno', (select u.nombre from public.usuarios u where u.id = v_dueno)
  );
end $$;

create or replace function public.finanzas_activar()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_ig uuid := public.mi_iglesia_id(); v_dueno uuid;
begin
  if v_ig is null or not exists (select 1 from public.usuarios u where u.id = auth.uid() and u.iglesia_id = v_ig
      and u.rol = 'admin' and coalesce(u.estado, 'activo') = 'activo') then
    perform public.wf_sin_permiso('encender Finanzas');
  end if;
  if not public.wf_plan_finanzas(v_ig) then raise exception 'Finanzas viene con los planes Crecimiento e Iglesia'; end if;
  select c.dueno_id into v_dueno from public.finanzas_config c where c.iglesia_id = v_ig;
  v_dueno := coalesce(v_dueno, public.wf_fundador_iglesia(v_ig));
  if v_dueno is distinct from auth.uid() then
    raise exception 'Finanzas la enciende %, el administrador principal de la iglesia',
      coalesce((select u.nombre from public.usuarios u where u.id = v_dueno), 'el administrador principal');
  end if;
  insert into public.finanzas_config (iglesia_id, activo, dueno_id) values (v_ig, true, auth.uid())
    on conflict (iglesia_id) do update set activo = true;
  return public.finanzas_plan_estado();
end $$;

revoke all on function public.wf_plan_finanzas(uuid) from public, anon;
revoke all on function public.finanzas_plan_estado() from public, anon;
revoke all on function public.finanzas_activar() from public, anon;
grant execute on function public.finanzas_plan_estado() to authenticated;
grant execute on function public.finanzas_activar() to authenticated;

-- ---------- Cajas sin saldo negativo ----------
-- Revisa (y aparta la caja mientras dura el guardado, igual que pasar_entre_cajas) que haya dinero para ese gasto.
-- Solo para quien maneja esa caja de su iglesia: a nadie más le dice cuánto hay.
create or replace function public.wf_revisar_saldo(p_caja uuid, p_monto numeric)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_nombre text; v_saldo numeric;
begin
  select c.nombre into v_nombre from public.finanzas_cajas c where c.id = p_caja and c.iglesia_id = public.mi_iglesia_id() for update;
  if not found or not public.wf_lidero_caja(p_caja) then perform public.wf_sin_permiso('sacar dinero de esa caja'); end if;
  v_saldo := public.wf_saldo_caja(p_caja);
  if round(coalesce(p_monto, 0), 2) > v_saldo then
    raise exception '% solo tiene %. Anota primero lo que entró.', v_nombre, public.wf_monto_texto(greatest(v_saldo, 0));
  end if;
end $$;
revoke all on function public.wf_revisar_saldo(uuid, numeric) from public, anon;
grant execute on function public.wf_revisar_saldo(uuid, numeric) to authenticated;

-- Un gasto que se anota desde la app (insert directo, rol authenticated) revisa el saldo. Las funciones de la base
-- (ventas, diezmo, inversión, pasar entre cajas) corren como dueño de la base y llevan sus propias cuentas.
create or replace function public.wf_gasto_con_saldo()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if new.tipo = 'gasto' and current_user = 'authenticated' then
    perform public.wf_revisar_saldo(new.caja_id, new.monto);
  end if;
  return new;
end $$;
drop trigger if exists wf_gasto_con_saldo on public.finanzas_movimientos;
create trigger wf_gasto_con_saldo before insert on public.finanzas_movimientos
  for each row execute function public.wf_gasto_con_saldo();

-- Darle dinero a una persona: igual que antes, y ahora también revisa que haya en la caja.
create or replace function public.finanzas_dar_dinero(p_caja uuid, p_monto numeric, p_categoria text, p_para text, p_firma text, p_firma2 text, p_nota text DEFAULT ''::text, p_fecha date DEFAULT NULL::date, p_recibo_path text DEFAULT NULL::text)
 returns finanzas_entregas
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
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
  perform public.wf_revisar_saldo(p_caja, p_monto);
  select nombre into v_yo from public.usuarios where id = auth.uid();
  insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, fecha, nota, creado_por, recibo_path)
  values (v_iglesia, p_caja, 'gasto', round(p_monto, 2), left(coalesce(nullif(btrim(p_categoria), ''), 'Otro'), 60), coalesce(p_fecha, public.wf_hoy_iglesia()),
    left('A ' || v_para || case when v_nota <> '' then ' · ' || v_nota else '' end, 300), auth.uid(), p_recibo_path)
  returning id into v_mov;
  insert into public.finanzas_entregas (iglesia_id, tipo, caja_id, monto, de_nombre, para_nombre, firmo, firma, firma2, nota, movimiento_id)
  values (v_iglesia, 'salida', p_caja, round(p_monto, 2), coalesce(v_yo, ''), v_para, coalesce(v_yo, ''), p_firma, p_firma2, left(v_nota, 300), v_mov)
  returning * into e;
  return e;
end $function$;
