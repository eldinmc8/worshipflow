-- Secreto para enviar-bienvenida (2026-11-30), mismo patrón que verificar_secreto_cron. Lo usa supabase/functions/enviar-bienvenida.

-- Secreto para llamar a enviar-bienvenida desde SQL (como cron_secret): se genera aquí mismo, nunca se escribe.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'bienvenida_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'bienvenida_secret');
  end if;
end $$;

create or replace function public.verificar_secreto_bienvenida(p_secreto text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'bienvenida_secret' and decrypted_secret = p_secreto
  );
$$;

revoke all on function public.verificar_secreto_bienvenida(text) from public, anon, authenticated;
grant execute on function public.verificar_secreto_bienvenida(text) to service_role;
