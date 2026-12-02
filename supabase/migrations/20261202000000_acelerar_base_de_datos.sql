-- Acelerar la base de datos (2026-12-02), avisos del asesor de rendimiento de Supabase.
-- No cambia ningún dato ni quién puede ver/hacer qué.

-- 1) Índices para las llaves foráneas que no tenían
create index if not exists avisos_bosquejo_enviados_iglesia_id_idx on public.avisos_bosquejo_enviados (iglesia_id);
create index if not exists avisos_bosquejo_enviados_usuario_id_idx on public.avisos_bosquejo_enviados (usuario_id);
create index if not exists beneficios_por_correo_iglesia_id_idx on public.beneficios_por_correo (iglesia_id);
create index if not exists bosquejos_iglesia_id_idx on public.bosquejos (iglesia_id);
create index if not exists codigos_invitacion_iglesia_id_idx on public.codigos_invitacion (iglesia_id);
create index if not exists comandos_en_vivo_usuario_id_idx on public.comandos_en_vivo (usuario_id);
create index if not exists pagos_eventos_iglesia_id_idx on public.pagos_eventos (iglesia_id);
create index if not exists transmisiones_evento_id_idx on public.transmisiones (evento_id);
create index if not exists tvs_por_vincular_iglesia_id_idx on public.tvs_por_vincular (iglesia_id);

-- 2) Mismas reglas, pero auth.uid() se calcula una vez por consulta y no por fila
-- "ver propio usuario" (usuarios) se queda como está a propósito: con (select auth.uid()) Postgres
-- marca "infinite recursion" al actualizar usuarios (la regla "admins editan todo" consulta usuarios
-- y vuelve a pasar por esta). Lo detectó la prueba aislamientoFk (usuarios.rol_id).

alter policy "mandar órdenes al en vivo" on public.comandos_en_vivo
  with check ((iglesia_id = mi_iglesia_id()) and (usuario_id = (select auth.uid())) and wf_puedo_mandar_comando(accion, bloque_id));

alter policy "admins ven el uso del asistente" on public.uso_asistente
  using (soy_super_admin() or ((iglesia_id = mi_iglesia_id()) and exists (
    select 1 from public.usuarios u where u.id = (select auth.uid()) and u.rol = 'admin')));

alter policy "admins ven las solicitudes de su iglesia" on public.solicitudes_ingreso
  using ((iglesia_id = mi_iglesia_id()) and exists (
    select 1 from public.usuarios u where u.id = (select auth.uid()) and u.rol = 'admin'));

alter policy "veo mi propia solicitud" on public.solicitudes_ingreso
  using (usuario_id = (select auth.uid()));
