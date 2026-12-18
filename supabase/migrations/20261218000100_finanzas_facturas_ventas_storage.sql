-- Fotos de las facturas de una venta: carpeta <iglesia>/ventas/<venta>/..., las sube y abre quien ve esa venta.
create or replace function public.wf_veo_venta_de_ruta(p_ruta text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare partes text[] := storage.foldername(p_ruta);
begin
  if coalesce(partes[2], '') <> 'ventas' or partes[3] !~ '^[0-9a-f-]{36}$' then return false; end if;
  return partes[1] = public.mi_iglesia_id()::text and public.wf_veo_venta(partes[3]::uuid);
end $$;
revoke execute on function public.wf_veo_venta_de_ruta(text) from public, anon;
grant execute on function public.wf_veo_venta_de_ruta(text) to authenticated;

drop policy if exists "finanzas lee facturas de ventas" on storage.objects;
create policy "finanzas lee facturas de ventas" on storage.objects for select to authenticated
  using (bucket_id = 'finanzas-recibos' and public.wf_veo_venta_de_ruta(name));
drop policy if exists "finanzas sube facturas de ventas" on storage.objects;
create policy "finanzas sube facturas de ventas" on storage.objects for insert to authenticated
  with check (bucket_id = 'finanzas-recibos' and public.wf_veo_venta_de_ruta(name));
