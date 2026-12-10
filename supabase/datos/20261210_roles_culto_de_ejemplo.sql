-- 2026-12-10: los cultos de ejemplo ya creados reciben 3 roles de alabanza vacíos (los nuevos ya nacen con ellos).
insert into roles_evento (evento_id, iglesia_id, nombre, orden)
select e.id, e.iglesia_id, r.nombre, r.orden
from eventos e
cross join (values ('Dirige la alabanza',0),('Voz',1),('Piano',2)) r(nombre,orden)
where e.titulo='Culto de ejemplo'
  and not exists (select 1 from roles_evento x where x.evento_id=e.id);
