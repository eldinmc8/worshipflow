// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";

// El pastor revisa los bosquejos (pedido de Eldin, 2026-12-25): las partes del bosquejo a las que se refiere cada
// comentario, aplicar una corrección y saber qué falta.
let respuestaRpc = { data: null, error: null };
const llamadas = [];
vi.mock("../supabaseClient.js", () => ({
  supabase: { rpc: async (nombre, args) => { llamadas.push([nombre, args]); return respuestaRpc; } },
  callUsersFunction: vi.fn(async () => ({})),
}));
const R = await import("../revisionBosquejo.js");

const b = {
  titulo: "La gracia que transforma", citaBase: { ref: "Efesios 2:8", version: "RVR1960", text: "Por gracia…" },
  ideaCentral: "Dios nos ama primero", mostrarIdea: false,
  puntos: [
    { id: "p1", titulo: "Nos encuentra", nota: "Zaqueo", versiculos: [], subpuntos: [{ id: "s1", titulo: "Nos busca", ideas: "Lucas 19", versiculos: [] }] },
    { id: "p2", titulo: "Nos cambia", nota: "", versiculos: [], subpuntos: [] },
  ],
  conclusiones: ["Ven a Él", "Él te cambia"],
};

describe("las partes del bosquejo", () => {
  it("lee el texto de cada parte (null si ya no existe)", () => {
    expect(R.valorDeParte(b, "titulo")).toBe("La gracia que transforma");
    expect(R.valorDeParte(b, "idea")).toBe("Dios nos ama primero");
    expect(R.valorDeParte(b, "cita")).toBe("Efesios 2:8");
    expect(R.valorDeParte(b, "punto:p2")).toBe("Nos cambia");
    expect(R.valorDeParte(b, "nota:p1")).toBe("Zaqueo");
    expect(R.valorDeParte(b, "sub:s1")).toBe("Nos busca");
    expect(R.valorDeParte(b, "ideas:s1")).toBe("Lucas 19");
    expect(R.valorDeParte(b, "conclusion:1")).toBe("Él te cambia");
    expect(R.valorDeParte(b, "punto:nada")).toBeNull();
    expect(R.valorDeParte(b, "conclusion:5")).toBeNull();
    expect(R.valorDeParte(b, "general")).toBeNull();
  });
  it("aplicar una corrección cambia solo esa parte, sin tocar el bosquejo original", () => {
    const c1 = R.conParte(b, "punto:p1", "La gracia nos encuentra");
    expect(c1.puntos[0].titulo).toBe("La gracia nos encuentra");
    expect(c1.puntos[1]).toBe(b.puntos[1]);
    expect(b.puntos[0].titulo).toBe("Nos encuentra");
    expect(R.conParte(b, "ideas:s1", "Lucas 19:10").puntos[0].subpuntos[0].ideas).toBe("Lucas 19:10");
    expect(R.conParte(b, "conclusion:0", "Ven tal como estás").conclusiones).toEqual(["Ven tal como estás", "Él te cambia"]);
    expect(R.conParte(b, "titulo", "Gracia").titulo).toBe("Gracia");
    // La cita, lo general o una parte que ya no está: no se cambian con texto.
    expect(R.conParte(b, "cita", "Juan 3:16")).toBe(b);
    expect(R.conParte(b, "punto:nada", "x")).toBe(b);
  });
  it("nombra cada parte y sabe en qué paso del asistente se corrige", () => {
    expect(R.nombreDeParte(b, "punto:p2")).toBe("Punto 2");
    expect(R.nombreDeParte(b, "nota:p1")).toBe("Nota del punto 1");
    expect(R.nombreDeParte(b, "sub:s1")).toBe("Subpunto 1·A");
    expect(R.nombreDeParte(b, "ideas:s1")).toBe("Ideas del subpunto 1·A");
    expect(R.nombreDeParte(b, "conclusion:1")).toBe("Conclusión 2");
    expect(R.nombreDeParte(b, "general")).toBe("Comentario general");
    expect(R.nombreDeParte(b, "punto:nada")).toBe("Un punto que ya quitaste");
    expect([R.pasoDeParte("titulo"), R.pasoDeParte("cita"), R.pasoDeParte("idea"), R.pasoDeParte("sub:s1"), R.pasoDeParte("general")]).toEqual([0, 1, 2, 3, 4]);
    expect(R.parteConTexto("cita")).toBe(false);
    expect(R.parteConTexto("conclusion:0")).toBe(true);
  });
});

describe("lo que falta y lo que ya se hizo", () => {
  const comentarios = [
    { id: "a", parte: "titulo", texto: "Más corto", original: "La gracia que transforma", sugerencia: "Gracia que transforma" },
    { id: "b", parte: "punto:p2", texto: "Agrega un versículo" },
    { id: "c", parte: "punto:borrado", texto: "x", sugerencia: "y" },
  ];
  it("una sugerencia está aplicada cuando la parte ya dice eso", () => {
    expect(R.sugerenciaAplicada(b, comentarios[0])).toBe(false);
    expect(R.sugerenciaAplicada(R.conParte(b, "titulo", "Gracia que transforma "), comentarios[0])).toBe(true);
    expect(R.sugerenciaAplicada(b, comentarios[1])).toBe(false); // sin sugerencia
  });
  it("pendientes: solo las sugerencias sin aplicar de partes que siguen ahí", () => {
    expect(R.sugerenciasPendientes(b, comentarios).map((c) => c.id)).toEqual(["a"]);
    expect(R.sugerenciasPendientes(R.conParte(b, "titulo", "Gracia que transforma"), comentarios)).toEqual([]);
  });
  it("sabe si el bosquejo cambió desde lo que tiene el pastor", () => {
    expect(R.cambioDesdeLaCopia(b, { ...b, guardadoAt: "2026-12-25" })).toBe(false);
    expect(R.cambioDesdeLaCopia({ ...b, titulo: "La gracia que transforma  " }, b)).toBe(false);
    expect(R.cambioDesdeLaCopia(R.conParte(b, "punto:p2", "Nos transforma"), b)).toBe(true);
    expect(R.cambioDesdeLaCopia(b, null)).toBe(false);
  });
  it("a Multimedia: libre si no es obligatorio; si lo es, solo aprobado", () => {
    expect(R.puedeIrAMultimedia({ obligatoria: false, revision: null })).toBe(true);
    expect(R.puedeIrAMultimedia({ obligatoria: true, revision: null })).toBe(false);
    expect(R.puedeIrAMultimedia({ obligatoria: true, revision: { estado: "devuelto" } })).toBe(false);
    expect(R.puedeIrAMultimedia({ obligatoria: true, revision: { estado: "aprobado" } })).toBe(true);
  });
  it("limpia lo que se manda: sin vacíos, recortado, el original solo junto a una sugerencia", () => {
    const limpios = R.limpiarComentarios([
      { id: "1", parte: "titulo", texto: "  Bien  ", original: "x" },
      { id: "2", parte: "idea", texto: "", sugerencia: "  " },
      { id: "3", parte: "idea", texto: "", original: "Antes", sugerencia: "Después" },
      null,
    ]);
    expect(limpios).toEqual([{ id: "1", parte: "titulo", texto: "Bien" }, { id: "3", parte: "idea", original: "Antes", sugerencia: "Después" }]);
  });
});

describe("la base", () => {
  beforeEach(() => { llamadas.length = 0; respuestaRpc = { data: null, error: null }; localStorage.clear(); });
  it("sin el SQL corrido (o sin conexión) no hay revisión", async () => {
    respuestaRpc = { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
    expect(await R.estadoPredicacion()).toBeNull();
  });
  it("con el SQL corrido trae quién revisa y el ajuste", async () => {
    respuestaRpc = { data: { version: 1, revision_obligatoria: true, pastores: [{ id: "u1", nombre: "Juan" }], soy_pastor: false, puedo_revisar: false }, error: null };
    expect(await R.estadoPredicacion()).toEqual({ version: 1, revisionObligatoria: true, avisoTresDias: null, pastores: [{ id: "u1", nombre: "Juan" }], soyPastor: false, puedoRevisar: false });
  });
  it("trae el recordatorio de 3 días solo si la base ya lo tiene (null = falta el SQL)", async () => {
    respuestaRpc = { data: { version: 1, revision_obligatoria: false, aviso_tres_dias: true, pastores: [], soy_pastor: false, puedo_revisar: false }, error: null };
    expect((await R.estadoPredicacion()).avisoTresDias).toBe(true);
    respuestaRpc = { data: { version: 1, revision_obligatoria: false, aviso_tres_dias: false, pastores: [], soy_pastor: false, puedo_revisar: false }, error: null };
    expect((await R.estadoPredicacion()).avisoTresDias).toBe(false);
  });
  it("devolver manda los comentarios limpios y si se aprueba", async () => {
    respuestaRpc = { data: { item_servicio_id: "B", evento_id: "E", estado: "devuelto", comentarios: [{ id: "1", parte: "general", texto: "Bien" }] }, error: null };
    const r = await R.devolverBosquejo("B", [{ id: "1", parte: "general", texto: " Bien " }, { id: "2", parte: "idea", texto: "" }], false);
    expect(llamadas).toEqual([["bosquejo_devolver", { p_bloque: "B", p_comentarios: [{ id: "1", parte: "general", texto: "Bien" }], p_aprobar: false }]]);
    expect(r).toMatchObject({ bloqueId: "B", eventoId: "E", estado: "devuelto" });
  });
  it("un error de permiso se explica sin tecnicismos", async () => {
    respuestaRpc = { data: null, error: { code: "42501", message: "No tienes permiso para revisar bosquejos" } };
    await expect(R.pedirRevision("B")).rejects.toThrow("No tienes permiso para hacer esto.");
  });
  it("lo que el pastor lleva escrito se guarda en el equipo hasta que lo manda", () => {
    R.guardarBorradorRevision("B", [{ id: "1", parte: "general", texto: "Hola" }]);
    expect(R.leerBorradorRevision("B")).toEqual([{ id: "1", parte: "general", texto: "Hola" }]);
    R.olvidarBorradorRevision("B");
    expect(R.leerBorradorRevision("B")).toBeNull();
  });
  it("dice cuándo fue en palabras", () => {
    const ahora = new Date(2026, 11, 25, 18, 0);
    expect(R.cuandoFue(new Date(2026, 11, 25, 9, 5).toISOString(), ahora)).toMatch(/^hoy a las /);
    expect(R.cuandoFue(new Date(2026, 11, 24, 9, 5).toISOString(), ahora)).toMatch(/^ayer a las /);
    expect(R.cuandoFue(new Date(2026, 11, 20, 9, 5).toISOString(), ahora)).toMatch(/^el domingo 20 de diciembre a las /);
    expect(R.cuandoFue(null)).toBe("");
  });
});
