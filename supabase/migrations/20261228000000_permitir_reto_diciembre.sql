-- El beneficio 'reto_diciembre' (3 meses a $9.99 sin mes gratis) no estaba en la lista de grupos permitidos de
-- iglesias.grupo_beneficio: al otorgarlo, la base lo rechazaba. Solo se agrega a la lista; no cambia ningún dato.
alter table public.iglesias drop constraint if exists iglesias_grupo_beneficio_check;
alter table public.iglesias add constraint iglesias_grupo_beneficio_check
  check (grupo_beneficio in ('fase_1', 'fase_2', 'lista_espera', 'reto_diciembre'));
