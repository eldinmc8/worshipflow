-- Aviso del bosquejo 3 días antes, además del día antes (pedido de Eldin, 2027-01-01).
-- avisos_bosquejo_enviados guarda ahora QUÉ aviso se mandó ("tres_dias" o "dia"), para que cada uno salga
-- una sola vez por bloque de Predicación y persona. Las filas que ya existen son del aviso de siempre
-- (dentro de las 24 h), por eso quedan como "dia". Lo usa supabase/functions/procesar-recordatorios.
alter table public.avisos_bosquejo_enviados
  add column if not exists aviso text not null default 'dia';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'avisos_bosquejo_enviados_aviso_check') then
    alter table public.avisos_bosquejo_enviados
      add constraint avisos_bosquejo_enviados_aviso_check check (aviso in ('tres_dias', 'dia'));
  end if;
end $$;

alter table public.avisos_bosquejo_enviados drop constraint if exists avisos_bosquejo_enviados_pkey;
alter table public.avisos_bosquejo_enviados add primary key (item_servicio_id, usuario_id, aviso);

-- Cada iglesia decide si quiere el aviso de 3 días (Eldin: "que las demás iglesias lo activen como quieran").
-- Apagado para todas; encendido en Iglesia Jesús El Buen Pastor, que lo pidió. Lo cambia el administrador en
-- Ajustes → Predicación (predicacion_aviso_tres_dias). El aviso del día antes sale siempre, como antes.
alter table public.iglesias
  add column if not exists aviso_bosquejo_tres_dias boolean not null default false;

update public.iglesias set aviso_bosquejo_tres_dias = true where id = '2c1f6141-a39c-4f36-bf7c-a4c4fe9ffbc2';

create or replace function public.predicacion_estado() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'version', 1,
    'revision_obligatoria', coalesce((select i.bosquejo_revision_obligatoria from public.iglesias i where i.id = public.mi_iglesia_id()), false),
    'aviso_tres_dias', coalesce((select i.aviso_bosquejo_tres_dias from public.iglesias i where i.id = public.mi_iglesia_id()), false),
    'pastores', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'nombre', u.nombre) order by u.nombre)
      from public.usuarios u where u.iglesia_id = public.mi_iglesia_id() and public.wf_revisa_bosquejos(u.id)), '[]'::jsonb),
    'soy_pastor', public.wf_revisa_bosquejos(auth.uid()),
    'puedo_revisar', public.wf_puedo_revisar_bosquejos()
  )
$$;
revoke execute on function public.predicacion_estado() from public, anon;
grant execute on function public.predicacion_estado() to authenticated;

-- Solo el administrador lo cambia, y solo en su iglesia.
create or replace function public.predicacion_aviso_tres_dias(p_activo boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.usuarios u where u.id = auth.uid() and u.rol = 'admin' and u.estado = 'activo') then
    perform public.wf_sin_permiso('cambiar los ajustes de la predicación');
  end if;
  update public.iglesias set aviso_bosquejo_tres_dias = coalesce(p_activo, false) where id = public.mi_iglesia_id();
  return public.predicacion_estado();
end $$;
revoke execute on function public.predicacion_aviso_tres_dias(boolean) from public, anon;
grant execute on function public.predicacion_aviso_tres_dias(boolean) to authenticated;
