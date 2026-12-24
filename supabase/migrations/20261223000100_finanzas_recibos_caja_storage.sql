-- Fotos de Finanzas sin huecos (Eldin, 2026-12-23; ver 20261223000000_finanzas_sin_huecos.sql).
--  · El líder o el tesorero de una caja ya puede adjuntar la foto del recibo: carpeta <iglesia>/cajas/<caja>/...
--    (antes solo quien ve todas las finanzas) y abrir las fotos de los movimientos de SU caja.
--  · La boleta del banco la abre también quien tiene que confirmar esa entrega.
create or replace function public.wf_subo_foto_de_caja(p_ruta text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare partes text[] := storage.foldername(p_ruta);
begin
  if coalesce(partes[2], '') <> 'cajas' or coalesce(partes[3], '') !~ '^[0-9a-f-]{36}$' then return false; end if;
  return partes[1] = public.mi_iglesia_id()::text and public.wf_lidero_caja(partes[3]::uuid);
end $$;

create or replace function public.wf_veo_foto_de_finanzas(p_ruta text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.wf_subo_foto_de_caja(p_ruta)
    or exists (select 1 from public.finanzas_movimientos m
                where m.recibo_path = p_ruta and m.iglesia_id = public.mi_iglesia_id() and public.wf_lidero_caja(m.caja_id))
    or exists (select 1 from public.finanzas_entregas e
                where e.comprobante_path = p_ruta and e.iglesia_id = public.mi_iglesia_id()
                  and ((e.para_usuario_id = auth.uid() and public.wf_finanzas_activas()) or public.wf_lidero_caja(e.caja_id)))
$$;
revoke execute on function public.wf_subo_foto_de_caja(text), public.wf_veo_foto_de_finanzas(text) from public, anon;
grant execute on function public.wf_subo_foto_de_caja(text), public.wf_veo_foto_de_finanzas(text) to authenticated;

drop policy if exists "finanzas lee fotos de su caja" on storage.objects;
create policy "finanzas lee fotos de su caja" on storage.objects for select to authenticated
  using (bucket_id = 'finanzas-recibos' and public.wf_veo_foto_de_finanzas(name));
drop policy if exists "finanzas sube fotos de su caja" on storage.objects;
create policy "finanzas sube fotos de su caja" on storage.objects for insert to authenticated
  with check (bucket_id = 'finanzas-recibos' and public.wf_subo_foto_de_caja(name));
