-- Prender Finanzas SOLO en Iglesia Jesús El Buen Pastor (Eldin, 2026-12-16: por ahora solo en su iglesia).
insert into public.finanzas_config (iglesia_id, activo, moneda) values ('2c1f6141-a39c-4f36-bf7c-a4c4fe9ffbc2', true, 'Q')
on conflict (iglesia_id) do update set activo = true;
