-- Consola de iglesias: ver CUÁLES iglesias están transmitiendo ahora (pedido de Eldin, 2026-12-04).
-- Antes solo se contaba cuántas (resumen_plataforma().en_vivo_ahora). Ahora trae el nombre de la iglesia,
-- el evento que están transmitiendo y desde cuándo. Solo nombres, títulos y fechas: nunca el contenido.
-- Exige soy_super_admin(). Correr en el editor SQL de Supabase.

create or replace function public.en_vivo_plataforma()
returns table (iglesia_id uuid, nombre text, evento_titulo text, evento_fecha date, libre boolean, desde timestamptz, actualizado timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.soy_super_admin() then
    raise exception 'Solo el super administrador puede ver la consola.' using errcode = '42501';
  end if;
  return query
    select s.iglesia_id,
           i.nombre,
           e.titulo,
           e.fecha,
           coalesce(s.libre, false),
           (select max(t.inicio) from public.transmisiones t where t.iglesia_id = s.iglesia_id),
           s.updated_at
    from public.sesiones_en_vivo s
    join public.iglesias i on i.id = s.iglesia_id
    left join public.eventos e on e.id = s.evento_id
    where s.evento_id is not null or coalesce(s.libre, false)
    order by i.nombre;
end $$;
revoke execute on function public.en_vivo_plataforma() from public, anon;
grant execute on function public.en_vivo_plataforma() to authenticated;
