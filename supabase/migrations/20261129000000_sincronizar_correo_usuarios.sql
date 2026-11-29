-- Cuando una persona cambia su correo desde Ajustes (Supabase le manda un enlace de confirmación al correo nuevo),
-- auth.users.email cambia al confirmar. Este trigger copia ese cambio a "usuarios.email" para que las dos tablas
-- no se desfasen. No toca iglesias ni beneficios.
create or replace function public.wf_sincronizar_correo_usuario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email and new.email is not null then
    update public.usuarios set email = lower(new.email) where id = new.id and email is distinct from lower(new.email);
  end if;
  return new;
end;
$$;

drop trigger if exists wf_sincronizar_correo_usuario on auth.users;
create trigger wf_sincronizar_correo_usuario
  after update of email on auth.users
  for each row execute function public.wf_sincronizar_correo_usuario();
