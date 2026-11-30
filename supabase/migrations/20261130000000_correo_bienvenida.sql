-- Correo de bienvenida (2026-11-30): cada iglesia lo recibe una sola vez.
-- bienvenida_enviada_en = cuándo se mandó (vacío = todavía no). Lo llenan crear-iglesia y enviar-bienvenida.
alter table public.iglesias add column if not exists bienvenida_enviada_en timestamptz;
