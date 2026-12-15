-- Correo "Te quedan X días de prueba: proyecta tu primer culto este domingo" (Eldin, 2026-12-15), función proyecta-domingo.
-- iglesias.domingo_enviado_en: se manda una sola vez por iglesia. Cron diario 16:30 UTC a las que les quedan 5 días
-- o menos de prueba sin haber proyectado.
alter table public.iglesias add column if not exists domingo_enviado_en timestamptz;

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then return; end if;
  perform cron.unschedule('proyecta-domingo') where exists (select 1 from cron.job where jobname = 'proyecta-domingo');
  perform cron.schedule('proyecta-domingo', '30 16 * * *', $cron$
    select net.http_post(
      url := 'https://oczqykwfdyfslsebinrl.supabase.co/functions/v1/proyecta-domingo',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-bienvenida-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'bienvenida_secret')),
      body := '{"enviar": true}'::jsonb
    );
  $cron$);
end $$;
