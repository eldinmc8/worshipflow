import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabaseClient.js";
import { edadDelLider, LIDER_AUSENTE_MS } from "./liderMusicos.js";

// "Dirigir a los músicos" fuera de vivo (Eldin, 2026-12-06): en el ensayo de un culto que no está en
// vivo, en un repertorio y en una canción suelta de la biblioteca, el líder toca "Dirigir" y los demás
// "Unirme a <nombre>", igual que en vivo. En vivo se usa la tabla musico_en_vivo (una fila por iglesia);
// aquí NO hay base de datos: cada ensayo es un canal de Realtime propio (broadcast), así dos ensayos a
// la vez no se mezclan y no se toca nada de la transmisión.
//
// El estado tiene la misma forma que el de vivo ({ liderId, liderNombre, songItemId, sectionIdx,
// heartbeat }) para que SongView use la misma lógica de líder/seguidor. El "heartbeat" se marca con la
// hora de ESTE equipo al recibir el mensaje (no con la del líder), así un reloj adelantado o atrasado
// no hace ver al líder como caído.

export function canalDeEnsayo(tipo, id) {
  return id ? `ensayo-${tipo}-${id}` : null;
}

// Lo que viaja: el estado + "edadMs" (hace cuánto supo de vida del líder quien lo manda). Así quien lo
// recibe calcula el heartbeat con SU reloj, y un equipo que solo repite lo que sabe no hace ver fresco a
// un líder que en realidad se fue.
export function estadoParaEnviar(estado, ahora = Date.now()) {
  if (!estado?.liderId) return { liderId: null };
  const edad = edadDelLider(estado, ahora);
  return { liderId: estado.liderId, liderNombre: estado.liderNombre || null, songItemId: estado.songItemId ?? null, sectionIdx: estado.sectionIdx || 0, edadMs: Number.isFinite(edad) ? edad : 0 };
}

export function estadoRecibido(payload, ahora = new Date()) {
  if (!payload || !payload.liderId) return null;
  const edad = Math.max(0, Number(payload.edadMs) || 0);
  return {
    liderId: payload.liderId,
    liderNombre: payload.liderNombre || null,
    songItemId: payload.songItemId ?? null,
    sectionIdx: payload.sectionIdx || 0,
    heartbeat: new Date(ahora.getTime() - edad).toISOString(),
  };
}

export function useEnsayoDirigido(canal, deviceId) {
  const [estado, setEstado] = useState(null);
  const [unido, setUnido] = useState(false);
  const estadoRef = useRef(null);
  const canalRef = useRef(null);
  estadoRef.current = estado;

  useEffect(() => {
    setEstado(null);
    setUnido(false);
    if (!canal) return undefined;
    const ch = supabase.channel(canal, { config: { broadcast: { self: false } } });
    ch.on("broadcast", { event: "estado" }, ({ payload }) => {
      const nuevo = estadoRecibido(payload);
      // Otro equipo tomó el mando: este deja de dirigir (gana el último que tocó "Dirigir").
      setEstado(nuevo);
      if (!nuevo) setUnido(false);
    });
    // Alguien recién llegado (o el mismo líder que volvió y se le recargó la app) pregunta quién dirige:
    // contesta cualquiera que lo sepa, con la edad real de lo que sabe.
    ch.on("broadcast", { event: "pedir" }, () => {
      const e = estadoRef.current;
      if (!e?.liderId) return;
      const yo = e.liderId === deviceId ? { ...e, heartbeat: new Date().toISOString() } : e;
      if (edadDelLider(yo) < LIDER_AUSENTE_MS) ch.send({ type: "broadcast", event: "estado", payload: estadoParaEnviar(yo) });
    });
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED") ch.send({ type: "broadcast", event: "pedir", payload: {} });
    });
    canalRef.current = ch;
    return () => { supabase.removeChannel(ch); if (canalRef.current === ch) canalRef.current = null; };
  }, [canal, deviceId]);

  // Quien dirige avisa "sigo aquí" cada 5 s aunque esté en la lista eligiendo la próxima canción.
  const soyLider = !!estado?.liderId && estado.liderId === deviceId;
  useEffect(() => {
    if (!soyLider) return undefined;
    const id = setInterval(() => {
      const e = estadoRef.current;
      if (e?.liderId === deviceId) canalRef.current?.send({ type: "broadcast", event: "estado", payload: estadoParaEnviar({ ...e, heartbeat: new Date().toISOString() }) });
    }, 5000);
    return () => clearInterval(id);
  }, [soyLider, deviceId]);

  // Mismo contrato que updateMusicoState de vivo: mezcla el cambio y, si queda un líder, lo manda.
  const actualizar = useCallback((patch) => {
    const base = estadoRef.current || {};
    const sig = { ...base, ...patch };
    const final = sig.liderId ? sig : null;
    estadoRef.current = final;
    setEstado(final);
    // Solo el líder (o quien deja de dirigir) avisa a los demás.
    if (base.liderId === deviceId || sig.liderId === deviceId || ("liderId" in patch && !patch.liderId)) {
      canalRef.current?.send({ type: "broadcast", event: "estado", payload: estadoParaEnviar(final?.liderId === deviceId ? { ...final, heartbeat: new Date().toISOString() } : final) });
    }
  }, [deviceId]);

  const reiniciar = useCallback(() => {
    estadoRef.current = null;
    setEstado(null);
    setUnido(false);
    canalRef.current?.send({ type: "broadcast", event: "estado", payload: { liderId: null } });
  }, []);

  return { estado, actualizar, reiniciar, unido, setUnido };
}
