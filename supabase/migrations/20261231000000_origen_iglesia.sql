-- De dónde llegó cada iglesia nueva (Eldin, 2026-12-31, pauta de enero 2027).
-- Guarda utm_source / utm_medium / utm_campaign / utm_content de los enlaces marcados, o el clic de un anuncio
-- (ttclid de TikTok, fbclid de Meta). Lo llena la función crear-iglesia al crear la iglesia (src/lib/origenVisita.js).
-- Nada de la persona: solo la red, el medio y la campaña. Las iglesias que ya existían quedan en null.
alter table public.iglesias add column if not exists origen jsonb;

comment on column public.iglesias.origen is
  'De dónde llegó al registrarse: {utm_source, utm_medium, utm_campaign, utm_content, ttclid, fbclid}. Null si no vino de un enlace marcado.';

-- Para ver cuántas iglesias trajo cada red:
--   select coalesce(origen->>'utm_source', 'sin marcar') as red, origen->>'utm_campaign' as campana, count(*)
--   from public.iglesias where created_at >= '2027-01-01' group by 1, 2 order by 3 desc;
