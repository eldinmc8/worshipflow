-- Finanzas de la iglesia, primera entrega (Eldin, 2026-12-16). Ver src/lib/finanzas.js y src/components/Finanzas.jsx.
--
-- El dinero vive en CAJAS: "Caja general" (diezmos y ofrendas) y "Ayuda a necesitados" (la ofrenda de amor del
-- domingo, que nunca se mezcla). La segunda entrega suma cajas por grupo, ventas y metas (tipo 'grupo' ya existe).
--
-- Quién lo ve: SOLO quienes se designen, no todos los admins (hay admins que solo manejan multimedia).
--   · El fundador (admin activo más antiguo de la iglesia, normalmente el pastor) entra siempre.
--   · Él (o un admin que ya tenga acceso) da acceso a otros en finanzas_acceso (tesorero, copastor).
--   · Ni el super admin de la plataforma ve los números de una iglesia.
-- Mientras se prueba, solo existe en las iglesias con finanzas_config.activo (lo prende el super admin).
--
-- Nada se borra a escondidas: un movimiento no se edita ni se borra; se ANULA con motivo (queda quién y cuándo)
-- y, si hace falta, se anota de nuevo bien. Cada movimiento lleva un número por iglesia (comprobante #).
-- El conteo de la ofrenda lo firman dos personas con el dedo; al cerrarlo ya no cambia y entra solo a Ingresos.

-- ---------- Configuración y acceso ----------
create table if not exists public.finanzas_config (
  iglesia_id uuid primary key references public.iglesias(id) on delete cascade,
  activo boolean not null default false,
  moneda text not null default 'Q' check (char_length(moneda) between 1 and 6),
  creado_en timestamptz not null default now()
);

create table if not exists public.finanzas_acceso (
  iglesia_id uuid not null default public.mi_iglesia_id() references public.iglesias(id) on delete cascade,
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  dado_por uuid default auth.uid(),
  creado_en timestamptz not null default now(),
  primary key (iglesia_id, usuario_id)
);

-- El fundador: el admin activo más antiguo de la iglesia.
create or replace function public.wf_fundador_iglesia(p_iglesia uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select u.id from public.usuarios u
  where u.iglesia_id = p_iglesia and u.rol = 'admin' and coalesce(u.estado, 'activo') = 'activo'
  order by u.created_at nulls last, u.id
  limit 1
$$;

create or replace function public.wf_finanzas_activas() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.finanzas_config c where c.iglesia_id = public.mi_iglesia_id() and c.activo)
$$;

-- ¿Puedo ver y anotar las finanzas de mi iglesia?
create or replace function public.wf_veo_finanzas() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.wf_finanzas_activas() and exists (
    select 1 from public.usuarios u
    where u.id = auth.uid() and coalesce(u.estado, 'activo') = 'activo' and (
      u.id = public.wf_fundador_iglesia(u.iglesia_id)
      or exists (select 1 from public.finanzas_acceso a where a.iglesia_id = u.iglesia_id and a.usuario_id = u.id)
    )
  )
$$;

-- ¿Puedo dar o quitar acceso? Admin con acceso a finanzas.
create or replace function public.wf_doy_acceso_finanzas() returns boolean
language sql stable security definer set search_path = public as $$
  select public.wf_veo_finanzas() and exists (select 1 from public.usuarios u where u.id = auth.uid() and u.rol = 'admin')
$$;

-- Lo que la app pregunta al abrir Inicio: si mostrar la tarjeta de Finanzas.
create or replace function public.finanzas_estado()
returns table (activo boolean, veo boolean, doy_acceso boolean, fundador uuid, moneda text)
language sql stable security definer set search_path = public as $$
  select public.wf_finanzas_activas(), public.wf_veo_finanzas(), public.wf_doy_acceso_finanzas(),
    case when public.wf_veo_finanzas() then public.wf_fundador_iglesia(public.mi_iglesia_id()) end,
    coalesce((select c.moneda from public.finanzas_config c where c.iglesia_id = public.mi_iglesia_id()), 'Q')
$$;

alter table public.finanzas_config enable row level security;
drop policy if exists finanzas_config_ver on public.finanzas_config;
create policy finanzas_config_ver on public.finanzas_config for select to authenticated
  using (public.soy_super_admin() or (iglesia_id = public.mi_iglesia_id() and public.wf_veo_finanzas()));
drop policy if exists finanzas_config_super on public.finanzas_config;
create policy finanzas_config_super on public.finanzas_config for all to authenticated
  using (public.soy_super_admin()) with check (public.soy_super_admin());
grant select, insert, update, delete on public.finanzas_config to authenticated;

-- Cambiar la moneda: quien ve las finanzas (sin poder tocar "activo").
create or replace function public.finanzas_cambiar_moneda(p_moneda text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.wf_veo_finanzas() then perform public.wf_sin_permiso('cambiar la moneda'); end if;
  update public.finanzas_config set moneda = left(btrim(p_moneda), 6)
  where iglesia_id = public.mi_iglesia_id() and char_length(btrim(p_moneda)) between 1 and 6;
end $$;

alter table public.finanzas_acceso enable row level security;
drop policy if exists finanzas_acceso_ver on public.finanzas_acceso;
create policy finanzas_acceso_ver on public.finanzas_acceso for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_veo_finanzas());
drop policy if exists finanzas_acceso_dar on public.finanzas_acceso;
create policy finanzas_acceso_dar on public.finanzas_acceso for insert to authenticated
  with check (iglesia_id = public.mi_iglesia_id() and public.wf_doy_acceso_finanzas()
    and exists (select 1 from public.usuarios u where u.id = usuario_id and u.iglesia_id = public.mi_iglesia_id()));
drop policy if exists finanzas_acceso_quitar on public.finanzas_acceso;
create policy finanzas_acceso_quitar on public.finanzas_acceso for delete to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_doy_acceso_finanzas());
grant select, insert, delete on public.finanzas_acceso to authenticated;

-- ---------- Cajas ----------
create table if not exists public.finanzas_cajas (
  id uuid primary key default gen_random_uuid(),
  iglesia_id uuid not null default public.mi_iglesia_id() references public.iglesias(id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 60),
  tipo text not null default 'otra' check (tipo in ('general', 'ayuda', 'grupo', 'otra')),
  ministerio_id uuid references public.ministerios(id) on delete set null,
  archivada boolean not null default false,
  creado_en timestamptz not null default now()
);
create index if not exists finanzas_cajas_iglesia on public.finanzas_cajas (iglesia_id);
create unique index if not exists finanzas_cajas_una_general on public.finanzas_cajas (iglesia_id) where tipo = 'general';
create unique index if not exists finanzas_cajas_una_ayuda on public.finanzas_cajas (iglesia_id) where tipo = 'ayuda';

alter table public.finanzas_cajas enable row level security;
drop policy if exists finanzas_cajas_todo on public.finanzas_cajas;
create policy finanzas_cajas_todo on public.finanzas_cajas for all to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_veo_finanzas())
  with check (iglesia_id = public.mi_iglesia_id() and public.wf_veo_finanzas());
grant select, insert, update on public.finanzas_cajas to authenticated;

-- Al abrir Finanzas por primera vez: crea la Caja general y Ayuda a necesitados si faltan.
create or replace function public.finanzas_preparar() returns void
language plpgsql security definer set search_path = public as $$
declare v_iglesia uuid := public.mi_iglesia_id();
begin
  if not public.wf_veo_finanzas() then perform public.wf_sin_permiso('ver las finanzas'); end if;
  insert into public.finanzas_cajas (iglesia_id, nombre, tipo) values (v_iglesia, 'Caja general', 'general')
    on conflict do nothing;
  insert into public.finanzas_cajas (iglesia_id, nombre, tipo) values (v_iglesia, 'Ayuda a necesitados', 'ayuda')
    on conflict do nothing;
end $$;

-- ---------- Conteo de la ofrenda ----------
create table if not exists public.finanzas_conteos (
  id uuid primary key default gen_random_uuid(),
  iglesia_id uuid not null default public.mi_iglesia_id() references public.iglesias(id) on delete cascade,
  fecha date not null default current_date,
  evento_id uuid references public.eventos(id) on delete set null,
  titulo text not null default '' check (char_length(titulo) <= 120),
  -- [{ caja_id, categoria, monto }]
  lineas jsonb not null default '[]'::jsonb check (jsonb_typeof(lineas) = 'array'),
  contador1 text not null default '' check (char_length(contador1) <= 80),
  firma1 text check (char_length(firma1) <= 200000),
  contador2 text not null default '' check (char_length(contador2) <= 80),
  firma2 text check (char_length(firma2) <= 200000),
  estado text not null default 'abierto' check (estado in ('abierto', 'cerrado')),
  total numeric(14,2),
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now(),
  cerrado_en timestamptz,
  cerrado_por uuid
);
create index if not exists finanzas_conteos_iglesia on public.finanzas_conteos (iglesia_id, fecha desc);

alter table public.finanzas_conteos enable row level security;
drop policy if exists finanzas_conteos_ver on public.finanzas_conteos;
create policy finanzas_conteos_ver on public.finanzas_conteos for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_veo_finanzas());
drop policy if exists finanzas_conteos_crear on public.finanzas_conteos;
create policy finanzas_conteos_crear on public.finanzas_conteos for insert to authenticated
  with check (iglesia_id = public.mi_iglesia_id() and public.wf_veo_finanzas() and estado = 'abierto' and cerrado_en is null);
-- Solo mientras está abierto (y no se puede cerrar por aquí: eso lo hace finanzas_cerrar_conteo).
drop policy if exists finanzas_conteos_editar on public.finanzas_conteos;
create policy finanzas_conteos_editar on public.finanzas_conteos for update to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_veo_finanzas() and estado = 'abierto')
  with check (iglesia_id = public.mi_iglesia_id() and estado = 'abierto' and cerrado_en is null);
drop policy if exists finanzas_conteos_borrar on public.finanzas_conteos;
create policy finanzas_conteos_borrar on public.finanzas_conteos for delete to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_veo_finanzas() and estado = 'abierto');
grant select, insert, update, delete on public.finanzas_conteos to authenticated;

-- ---------- Movimientos ----------
create table if not exists public.finanzas_movimientos (
  id uuid primary key default gen_random_uuid(),
  iglesia_id uuid not null default public.mi_iglesia_id() references public.iglesias(id) on delete cascade,
  numero int,
  caja_id uuid not null references public.finanzas_cajas(id) on delete restrict,
  tipo text not null check (tipo in ('ingreso', 'gasto')),
  monto numeric(14,2) not null check (monto > 0 and monto < 1000000000),
  categoria text not null default '' check (char_length(categoria) <= 60),
  fecha date not null default current_date,
  nota text not null default '' check (char_length(nota) <= 300),
  recibo_path text check (char_length(recibo_path) <= 300),
  conteo_id uuid references public.finanzas_conteos(id) on delete restrict,
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now(),
  anulado_en timestamptz,
  anulado_por uuid,
  motivo_anulacion text check (char_length(motivo_anulacion) <= 200),
  unique (iglesia_id, numero)
);
create index if not exists finanzas_mov_iglesia_fecha on public.finanzas_movimientos (iglesia_id, fecha desc);
create index if not exists finanzas_mov_caja on public.finanzas_movimientos (caja_id);

-- Número de comprobante por iglesia (1, 2, 3…), sin saltos por carreras: candado por iglesia.
create or replace function public.wf_numero_movimiento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('finanzas_mov_' || new.iglesia_id::text));
  select coalesce(max(m.numero), 0) + 1 into new.numero from public.finanzas_movimientos m where m.iglesia_id = new.iglesia_id;
  return new;
end $$;
drop trigger if exists wf_numero_movimiento on public.finanzas_movimientos;
create trigger wf_numero_movimiento before insert on public.finanzas_movimientos
  for each row execute function public.wf_numero_movimiento();

alter table public.finanzas_movimientos enable row level security;
drop policy if exists finanzas_mov_ver on public.finanzas_movimientos;
create policy finanzas_mov_ver on public.finanzas_movimientos for select to authenticated
  using (iglesia_id = public.mi_iglesia_id() and public.wf_veo_finanzas());
drop policy if exists finanzas_mov_crear on public.finanzas_movimientos;
create policy finanzas_mov_crear on public.finanzas_movimientos for insert to authenticated
  with check (iglesia_id = public.mi_iglesia_id() and public.wf_veo_finanzas()
    and creado_por = auth.uid() and anulado_en is null and conteo_id is null
    and exists (select 1 from public.finanzas_cajas c where c.id = caja_id and c.iglesia_id = public.mi_iglesia_id()));
-- Sin políticas de update ni delete: se anula con finanzas_anular_movimiento.
grant select, insert on public.finanzas_movimientos to authenticated;

create or replace function public.finanzas_anular_movimiento(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.wf_veo_finanzas() then perform public.wf_sin_permiso('anular movimientos'); end if;
  if char_length(btrim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribe por qué se anula'; end if;
  update public.finanzas_movimientos
     set anulado_en = now(), anulado_por = auth.uid(), motivo_anulacion = left(btrim(p_motivo), 200)
   where id = p_id and iglesia_id = public.mi_iglesia_id() and anulado_en is null;
  if not found then raise exception 'Ese movimiento ya no se puede anular'; end if;
end $$;

-- Cerrar el conteo: revisa las dos firmas y los montos, y anota cada línea como ingreso de su caja.
create or replace function public.finanzas_cerrar_conteo(p_id uuid) returns numeric
language plpgsql security definer set search_path = public as $$
declare
  c public.finanzas_conteos;
  l jsonb;
  v_total numeric(14,2) := 0;
  v_monto numeric(14,2);
begin
  if not public.wf_veo_finanzas() then perform public.wf_sin_permiso('cerrar el conteo'); end if;
  select * into c from public.finanzas_conteos where id = p_id and iglesia_id = public.mi_iglesia_id() for update;
  if not found or c.estado <> 'abierto' then raise exception 'Ese conteo ya está cerrado'; end if;
  if char_length(btrim(c.contador1)) = 0 or char_length(btrim(c.contador2)) = 0 then raise exception 'Faltan los nombres de quienes contaron'; end if;
  if lower(btrim(c.contador1)) = lower(btrim(c.contador2)) then raise exception 'Deben contar dos personas distintas'; end if;
  if coalesce(c.firma1, '') = '' or coalesce(c.firma2, '') = '' then raise exception 'Faltan las dos firmas'; end if;
  for l in select * from jsonb_array_elements(c.lineas) loop
    v_monto := round(coalesce((l->>'monto')::numeric, 0), 2);
    if v_monto > 0 then
      if not exists (select 1 from public.finanzas_cajas k where k.id = (l->>'caja_id')::uuid and k.iglesia_id = c.iglesia_id) then
        raise exception 'Una caja del conteo no existe';
      end if;
      insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, fecha, nota, conteo_id, creado_por)
      values (c.iglesia_id, (l->>'caja_id')::uuid, 'ingreso', v_monto, left(coalesce(l->>'categoria', 'Ofrenda'), 60), c.fecha,
        left(coalesce(nullif(c.titulo, ''), 'Conteo de la ofrenda') || ' · contaron ' || c.contador1 || ' y ' || c.contador2, 300), c.id, auth.uid());
      v_total := v_total + v_monto;
    end if;
  end loop;
  if v_total <= 0 then raise exception 'El conteo no tiene montos'; end if;
  update public.finanzas_conteos set estado = 'cerrado', total = v_total, cerrado_en = now(), cerrado_por = auth.uid() where id = c.id;
  return v_total;
end $$;

revoke execute on function public.finanzas_estado(), public.finanzas_preparar(), public.finanzas_cambiar_moneda(text),
  public.finanzas_anular_movimiento(uuid, text), public.finanzas_cerrar_conteo(uuid) from public, anon;
grant execute on function public.finanzas_estado(), public.finanzas_preparar(), public.finanzas_cambiar_moneda(text),
  public.finanzas_anular_movimiento(uuid, text), public.finanzas_cerrar_conteo(uuid) to authenticated;
-- Las fotos de los recibos (bucket privado) van en 20261216000100_finanzas_recibos_storage.sql.
