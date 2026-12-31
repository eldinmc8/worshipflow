// Base de mentira para probar cómo se guardan las canciones. Se porta como la de verdad en lo que importa: no deja crear dos
// veces el mismo id ni guardar partes de una canción que no existe.
import { makeFakeSupabase } from "../fakeSupabase.js";

export const HIJAS = ["secciones_cancion", "estructura_cancion", "diapositivas_letra"];
export const SIN_SENAL = { message: "TypeError: Failed to fetch", status: 0 };
export const copia = (x) => JSON.parse(JSON.stringify(x));
export const con = (c, cambios) => { const n = copia(c); cambios(n); return n; };
export const NUEVA = {
  id: "s1", title: "Tierra nueva", key: "D", tempo: 72, compas: "", artist: "Unknown", themes: "", category: "corito", favorite: false, hasAttachment: false,
  defaultStructure: ["v1", "c", "v2", "c"],
  blocks: {
    v1: { badge: "V1", label: "Estrofa 1", bars: 8, lines: ["[D]Hay una tierra", "nueva [G]para mí"] },
    c: { badge: "C", label: "Coro", bars: 8, lines: ["[A]Aleluya"] },
    v2: { badge: "V2", label: "Estrofa 2", bars: 8, lines: ["Donde el sol", "no se apaga"] },
  },
  letra: { v1: [["Hay una tierra", "nueva para mí"]], c: [["Aleluya"]], v2: [["Donde el sol"], ["no se apaga"]] },
};

// db: las tablas. alHacer(tabla, op, filas): devuelve un error para que esa consulta falle, o una promesa para que se tarde;
// también sirve para meter ahí lo de otra persona. pasos: lo que se escribió.
export const base = { db: null, cliente: null, alHacer: null, pasos: [] };
export function vaciar() {
  const { client, db } = makeFakeSupabase(Object.fromEntries(["canciones", "adjuntos_cancion", ...HIJAS].map((t) => [t, []])));
  Object.assign(base, { db, cliente: client, alHacer: null });
}

export function consulta(tabla) {
  const q = base.cliente.from(tabla);
  let op = "select", filas = null;
  const responder = (error) => {
    if (error) return { data: null, error, status: error.status ?? 400 };
    const existe = (id) => base.db.canciones.some((c) => c.id === id);
    const repetida = (f) => (tabla === "canciones" ? existe(f.id) : tabla === "secciones_cancion" && base.db[tabla].some((x) => x.cancion_id === f.cancion_id && x.clave === f.clave));
    if (op === "insert" && filas.some(repetida)) return { data: null, error: { code: "23505", message: "duplicate key" }, status: 409 };
    if (HIJAS.includes(tabla) && ["insert", "upsert"].includes(op) && filas.some((f) => !existe(f.cancion_id))) return { data: null, error: { code: "23503", message: "violates foreign key" }, status: 409 };
    return q;
  };
  const api = new Proxy(q, {
    get(o, prop) {
      if (prop === "then") return (ok, mal) => {
        const error = base.alHacer?.(tabla, op, filas);
        if (op !== "select") base.pasos.push(`${op} ${tabla}`);
        if (typeof error?.then === "function") return error.then(responder).then(ok, mal);
        const r = responder(error);
        return r === q ? q.then(ok, mal) : Promise.resolve(r).then(ok, mal);
      };
      if (["insert", "update", "upsert", "delete"].includes(prop)) return (d, x) => { op = prop; filas = Array.isArray(d) ? d : d ? [d] : []; o[prop](d, x); return api; };
      if (typeof o[prop] !== "function") return o[prop];
      return (...a) => { o[prop](...a); return api; };
    },
  });
  return api;
}
