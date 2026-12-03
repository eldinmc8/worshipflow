-- Pista de una canción (pedido de Eldin, 2026-12-03, ver src/lib/pistaCancion.js): un MP3 subido o un
-- enlace (también de YouTube) para cantar con pista; Multimedia le da play en la consola y pasa la letra
-- aparte. { url, nombre, autoplay, repetir }. Sin pista = null. Las reglas (RLS) de canciones ya cubren
-- la columna nueva.
alter table public.canciones add column if not exists pista jsonb;
