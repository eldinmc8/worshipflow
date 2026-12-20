-- WhatsApp de quien crea la iglesia (pedido de Eldin, 2026-12-20: "para darles acompañamiento a las nuevas iglesias
-- vamos a solicitar que ingresen su número de teléfono, así tenemos esa base de datos y podemos contactarlos por
-- WhatsApp").
--
-- Va en una tabla aparte y NO en `usuarios` ni en `iglesias`, porque esas dos las lee toda la iglesia: el número solo
-- lo ven la propia persona y el super admin (la consola de WorshipFlow). Lo guarda la función crear-iglesia al crear la
-- iglesia (con el service role) y la persona lo puede corregir en Ajustes → Mi WhatsApp.
--
-- El número se guarda completo y sin espacios, con el código del país: +50239816407.

create table if not exists public.contactos_whatsapp (
  usuario_id uuid primary key references public.usuarios(id) on delete cascade,
  iglesia_id uuid not null references public.iglesias(id) on delete cascade,
  telefono text not null check (telefono ~ '^\+[1-9][0-9]{7,14}$'),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists contactos_whatsapp_iglesia_idx on public.contactos_whatsapp (iglesia_id);

alter table public.contactos_whatsapp enable row level security;
revoke all on public.contactos_whatsapp from anon, authenticated;
grant select, insert, update, delete on public.contactos_whatsapp to authenticated;

-- Ver: la propia persona y el super admin. Nadie más de la iglesia.
drop policy if exists contactos_whatsapp_ver on public.contactos_whatsapp;
create policy contactos_whatsapp_ver on public.contactos_whatsapp
  for select to authenticated
  using (usuario_id = auth.uid() or public.soy_super_admin());

-- Guardar o corregir el propio número (siempre en su propia iglesia). El super admin también puede.
drop policy if exists contactos_whatsapp_guardar on public.contactos_whatsapp;
create policy contactos_whatsapp_guardar on public.contactos_whatsapp
  for insert to authenticated
  with check ((usuario_id = auth.uid() and iglesia_id = public.mi_iglesia_id()) or public.soy_super_admin());

drop policy if exists contactos_whatsapp_corregir on public.contactos_whatsapp;
create policy contactos_whatsapp_corregir on public.contactos_whatsapp
  for update to authenticated
  using (usuario_id = auth.uid() or public.soy_super_admin())
  with check ((usuario_id = auth.uid() and iglesia_id = public.mi_iglesia_id()) or public.soy_super_admin());

drop policy if exists contactos_whatsapp_quitar on public.contactos_whatsapp;
create policy contactos_whatsapp_quitar on public.contactos_whatsapp
  for delete to authenticated
  using (usuario_id = auth.uid() or public.soy_super_admin());

-- La fecha de "actualizado" se pone sola.
create or replace function public.wf_contactos_whatsapp_actualizado()
returns trigger language plpgsql set search_path = public as $$
begin
  new.actualizado_en := now();
  return new;
end $$;

drop trigger if exists contactos_whatsapp_actualizado on public.contactos_whatsapp;
create trigger contactos_whatsapp_actualizado before update on public.contactos_whatsapp
  for each row execute function public.wf_contactos_whatsapp_actualizado();

-- Para ver la lista en el editor SQL (las iglesias más nuevas primero):
--   select i.nombre as iglesia, u.nombre, u.email, c.telefono, c.creado_en
--   from public.contactos_whatsapp c
--   join public.usuarios u on u.id = c.usuario_id
--   join public.iglesias i on i.id = c.iglesia_id
--   order by c.creado_en desc;
