-- Culto de ejemplo para iglesias ya registradas que nunca proyectaron (Eldin, 2026-12-09).
-- Generado desde supabase/functions/_shared/cultoDemo.js (la misma plantilla que usa crear-iglesia).
-- No se repite: se salta a toda iglesia que ya tenga un evento "Culto de ejemplo".
do $$
declare
  tpl_txt text := '{"evento":{"id":"ID0","iglesia_id":"IGLESIA","titulo":"Culto de ejemplo","fecha":"FECHA","hora":"10:00:00","es_plantilla":false,"creado_por":null},"items":[{"id":"ID1","evento_id":"ID0","iglesia_id":"IGLESIA","orden":0,"tipo":"bloque","titulo":"Bienvenida","descripcion":"Este es un culto de ejemplo para que veas lo fácil que es proyectar. Ábrelo en la consola (En vivo) y pasa las diapositivas. Puedes cambiarlo, usarlo de verdad o borrarlo.","estructura":[]},{"id":"ID2","evento_id":"ID0","iglesia_id":"IGLESIA","orden":1,"tipo":"slide","titulo":"¡Bienvenidos!","descripcion":"","subtitulo":"Qué bueno que estás aquí","fondo_tipo":"color","fondo_color":"#1B2029","es_punto_bosquejo":false,"estructura":[]},{"id":"ID3","evento_id":"ID0","iglesia_id":"IGLESIA","orden":2,"tipo":"bloque","titulo":"Alabanza","descripcion":"","estructura":[]},{"id":"ID4","evento_id":"ID0","iglesia_id":"IGLESIA","orden":3,"tipo":"cancion","cancion_id":"SONG0","estructura":[]},{"id":"ID5","evento_id":"ID0","iglesia_id":"IGLESIA","orden":4,"tipo":"cancion","cancion_id":"SONG1","estructura":[]},{"id":"ID6","evento_id":"ID0","iglesia_id":"IGLESIA","orden":5,"tipo":"cancion","cancion_id":"SONG2","estructura":[]},{"id":"ID7","evento_id":"ID0","iglesia_id":"IGLESIA","orden":6,"tipo":"cancion","cancion_id":"SONG3","estructura":[]},{"id":"ID8","evento_id":"ID0","iglesia_id":"IGLESIA","orden":7,"tipo":"cancion","cancion_id":"SONG4","estructura":[]},{"id":"ID9","evento_id":"ID0","iglesia_id":"IGLESIA","orden":8,"tipo":"bloque","titulo":"Lectura de la Palabra","descripcion":"","estructura":[]},{"id":"ID10","evento_id":"ID0","iglesia_id":"IGLESIA","orden":9,"tipo":"biblia","referencia":"Salmos 145:3","version_biblia":"RV1960","texto_biblia":"Grande es Jehová, y digno de suprema alabanza; Y su grandeza es inescrutable.","libro_id":19,"libro_nombre":"Salmos","capitulo":145,"versiculo_inicio":3,"versiculo_fin":3,"estructura":[]},{"id":"ID11","evento_id":"ID0","iglesia_id":"IGLESIA","orden":10,"tipo":"bloque","titulo":"Predicación","descripcion":"Sermón de ejemplo: La grandeza de Dios","estructura":[]},{"id":"ID12","evento_id":"ID0","iglesia_id":"IGLESIA","orden":11,"tipo":"slide","titulo":"La grandeza de Dios","descripcion":"","subtitulo":"","fondo_tipo":"color","fondo_color":"#1B2029","es_punto_bosquejo":true,"estructura":{"bosquejoDe":"ID11"}},{"id":"ID13","evento_id":"ID0","iglesia_id":"IGLESIA","orden":12,"tipo":"slide","titulo":"Grande en su creación","descripcion":"","subtitulo":"","fondo_tipo":"color","fondo_color":"#1B2029","es_punto_bosquejo":true,"estructura":{"bosquejoDe":"ID11","punto":1}},{"id":"ID14","evento_id":"ID0","iglesia_id":"IGLESIA","orden":13,"tipo":"biblia","referencia":"Salmos 19:1","version_biblia":"RV1960","texto_biblia":"Los cielos cuentan la gloria de Dios, Y el firmamento anuncia la obra de sus manos.","libro_id":19,"libro_nombre":"Salmos","capitulo":19,"versiculo_inicio":1,"versiculo_fin":1,"estructura":{"bosquejoDe":"ID11","punto":1}},{"id":"ID15","evento_id":"ID0","iglesia_id":"IGLESIA","orden":14,"tipo":"slide","titulo":"Grande en su poder","descripcion":"","subtitulo":"","fondo_tipo":"color","fondo_color":"#1B2029","es_punto_bosquejo":true,"estructura":{"bosquejoDe":"ID11","punto":2}},{"id":"ID16","evento_id":"ID0","iglesia_id":"IGLESIA","orden":15,"tipo":"biblia","referencia":"Jeremías 32:17","version_biblia":"RV1960","texto_biblia":"¡Oh Señor Jehová! he aquí que tú hiciste el cielo y la tierra con tu gran poder, y con tu brazo extendido, ni hay nada que sea difícil para ti;","libro_id":24,"libro_nombre":"Jeremías","capitulo":32,"versiculo_inicio":17,"versiculo_fin":17,"estructura":{"bosquejoDe":"ID11","punto":2}},{"id":"ID17","evento_id":"ID0","iglesia_id":"IGLESIA","orden":16,"tipo":"slide","titulo":"Grande en su amor","descripcion":"","subtitulo":"","fondo_tipo":"color","fondo_color":"#1B2029","es_punto_bosquejo":true,"estructura":{"bosquejoDe":"ID11","punto":3}},{"id":"ID18","evento_id":"ID0","iglesia_id":"IGLESIA","orden":17,"tipo":"biblia","referencia":"Juan 3:16","version_biblia":"RV1960","texto_biblia":"Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.","libro_id":43,"libro_nombre":"Juan","capitulo":3,"versiculo_inicio":16,"versiculo_fin":16,"estructura":{"bosquejoDe":"ID11","punto":3}},{"id":"ID19","evento_id":"ID0","iglesia_id":"IGLESIA","orden":18,"tipo":"slide","titulo":"Un Dios tan grande merece toda nuestra adoración","descripcion":"","subtitulo":"","fondo_tipo":"color","fondo_color":"#1B2029","es_punto_bosquejo":true,"estructura":{"bosquejoDe":"ID11","conclusion":1}},{"id":"ID20","evento_id":"ID0","iglesia_id":"IGLESIA","orden":19,"tipo":"bloque","titulo":"Ofrenda","descripcion":"","estructura":[]},{"id":"ID21","evento_id":"ID0","iglesia_id":"IGLESIA","orden":20,"tipo":"bloque","titulo":"Despedida","descripcion":"","estructura":[]},{"id":"ID22","evento_id":"ID0","iglesia_id":"IGLESIA","orden":21,"tipo":"slide","titulo":"Dios les bendiga","descripcion":"","subtitulo":"¡Los esperamos el próximo domingo!","fondo_tipo":"color","fondo_color":"#1B2029","es_punto_bosquejo":false,"estructura":[]}],"bosquejo":{"item_servicio_id":"ID11","evento_id":"ID0","iglesia_id":"IGLESIA","titulo":"La grandeza de Dios","cita_base":null,"idea_central":"","mostrar_idea":false,"puntos":[{"id":"demo-p1","titulo":"Grande en su creación","nota":"Todo lo que vemos habla de Él: el cielo, el mar, cada amanecer.","versiculos":[{"ref":"Salmos 19:1","version":"RV1960","text":"Los cielos cuentan la gloria de Dios, Y el firmamento anuncia la obra de sus manos.","bookId":19,"bookName":"Salmos","chapter":19,"verseStart":1,"verseEnd":1}],"subpuntos":[]},{"id":"demo-p2","titulo":"Grande en su poder","nota":"No hay problema demasiado grande para Dios.","versiculos":[{"ref":"Jeremías 32:17","version":"RV1960","text":"¡Oh Señor Jehová! he aquí que tú hiciste el cielo y la tierra con tu gran poder, y con tu brazo extendido, ni hay nada que sea difícil para ti;","bookId":24,"bookName":"Jeremías","chapter":32,"verseStart":17,"verseEnd":17}],"subpuntos":[]},{"id":"demo-p3","titulo":"Grande en su amor","nota":"Su grandeza más hermosa: nos amó y dio a su Hijo.","versiculos":[{"ref":"Juan 3:16","version":"RV1960","text":"Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.","bookId":43,"bookName":"Juan","chapter":3,"verseStart":16,"verseEnd":16}],"subpuntos":[]}],"conclusiones":["Un Dios tan grande merece toda nuestra adoración"],"enviado_at":"2026-12-09T21:00:00.000Z","updated_at":"2026-12-09T21:00:00.000Z"},"tokens":["ID0","ID1","ID2","ID3","ID4","ID5","ID6","ID7","ID8","ID9","ID10","ID11","ID12","ID13","ID14","ID15","ID16","ID17","ID18","ID19","ID20","ID21","ID22"]}';
  t text; ig record; songs jsonb; d date; datos jsonb; arr jsonb; it jsonb; k int; n int; creador uuid; hechas int := 0; fallas int := 0;
begin
  for ig in
    select i.id, i.zona_horaria from iglesias i
    where not exists (select 1 from sesiones_en_vivo s where s.iglesia_id = i.id)
      and not exists (select 1 from transmisiones x where x.iglesia_id = i.id)
      and not exists (select 1 from eventos e where e.iglesia_id = i.id and e.titulo = 'Culto de ejemplo')
  loop
    begin
      t := replace(tpl_txt, '"IGLESIA"', '"' || ig.id || '"');
      for k in 0 .. (jsonb_array_length((tpl_txt::jsonb)->'tokens') - 1) loop
        t := replace(t, '"ID' || k || '"', '"' || gen_random_uuid() || '"');
      end loop;
      d := (now() at time zone coalesce(ig.zona_horaria, 'Etc/GMT+6'))::date;
      d := d + (7 - extract(dow from d)::int);
      t := replace(t, '"FECHA"', '"' || d || '"');
      datos := t::jsonb;
      select coalesce(jsonb_agg(to_jsonb(x.id) order by x.orden), '[]'::jsonb) into songs from (
        select distinct on (f.orden) f.orden, c.id from canciones_de_fabrica f
        join canciones cf on cf.id = f.cancion_id
        join canciones c on c.iglesia_id = ig.id and lower(trim(c.titulo)) = lower(trim(cf.titulo))
        order by f.orden, c.created_at) x;
      select u.id into creador from usuarios u where u.iglesia_id = ig.id and u.rol = 'admin' and u.estado = 'activo' order by u.created_at limit 1;
      arr := '[]'::jsonb; n := 0;
      for it in select * from jsonb_array_elements(datos->'items') loop
        if it->>'tipo' = 'cancion' then
          k := substring(it->>'cancion_id' from 5)::int;
          if k >= jsonb_array_length(songs) then continue; end if;
          it := jsonb_set(it, '{cancion_id}', songs->k);
        end if;
        arr := arr || jsonb_build_array(jsonb_set(it, '{orden}', to_jsonb(n)));
        n := n + 1;
      end loop;
      insert into eventos (id, iglesia_id, titulo, fecha, hora, es_plantilla, creado_por)
        select (datos->'evento'->>'id')::uuid, ig.id, datos->'evento'->>'titulo', d, (datos->'evento'->>'hora')::time, false, creador;
      insert into items_servicio (id, evento_id, iglesia_id, orden, tipo, titulo, descripcion, subtitulo, cancion_id, referencia, version_biblia, texto_biblia, libro_id, libro_nombre, capitulo, versiculo_inicio, versiculo_fin, fondo_tipo, fondo_color, es_punto_bosquejo, estructura)
        select x.id, x.evento_id, x.iglesia_id, x.orden, x.tipo, x.titulo, x.descripcion, x.subtitulo, x.cancion_id, x.referencia, x.version_biblia, x.texto_biblia, x.libro_id, x.libro_nombre, x.capitulo, x.versiculo_inicio, x.versiculo_fin, coalesce(x.fondo_tipo, 'color'), x.fondo_color, coalesce(x.es_punto_bosquejo, false), coalesce(x.estructura, '[]'::jsonb)
        from jsonb_to_recordset(arr) as x(id uuid, evento_id uuid, iglesia_id uuid, orden int, tipo text, titulo text, descripcion text, subtitulo text, cancion_id uuid, referencia text, version_biblia text, texto_biblia text, libro_id int, libro_nombre text, capitulo int, versiculo_inicio int, versiculo_fin int, fondo_tipo text, fondo_color text, es_punto_bosquejo boolean, estructura jsonb);
      insert into bosquejos (item_servicio_id, evento_id, iglesia_id, titulo, cita_base, idea_central, mostrar_idea, puntos, conclusiones, enviado_at, updated_at)
        select (b->>'item_servicio_id')::uuid, (b->>'evento_id')::uuid, ig.id, b->>'titulo', null, '', false, b->'puntos', b->'conclusiones', now(), now()
        from (select datos->'bosquejo' as b) q;
      hechas := hechas + 1;
    exception when others then
      fallas := fallas + 1;
      raise warning 'culto de ejemplo falló para iglesia %: %', ig.id, sqlerrm;
    end;
  end loop;
  raise notice 'Culto de ejemplo: % iglesias listas, % con error', hechas, fallas;
end $$;
