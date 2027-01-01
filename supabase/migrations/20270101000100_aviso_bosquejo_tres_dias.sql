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
