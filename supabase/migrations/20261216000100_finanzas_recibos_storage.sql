-- Fotos de los recibos de Finanzas (ver 20261216000000_finanzas.sql). Bucket PRIVADO: solo quien ve las
-- finanzas de esa iglesia las abre (con enlace firmado). Carpeta = id de la iglesia.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('finanzas-recibos', 'finanzas-recibos', false, 10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists "finanzas lee recibos" on storage.objects;
create policy "finanzas lee recibos" on storage.objects for select to authenticated
  using (bucket_id = 'finanzas-recibos' and (storage.foldername(name))[1] = public.mi_iglesia_id()::text and public.wf_veo_finanzas());
drop policy if exists "finanzas sube recibos" on storage.objects;
create policy "finanzas sube recibos" on storage.objects for insert to authenticated
  with check (bucket_id = 'finanzas-recibos' and (storage.foldername(name))[1] = public.mi_iglesia_id()::text and public.wf_veo_finanzas());
