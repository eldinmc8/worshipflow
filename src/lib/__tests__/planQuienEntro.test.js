import { beforeEach, describe, expect, it, vi } from "vitest";

// El plan se preguntaba antes de iniciar sesión (PlanesHost está puesto desde el arranque), volvía vacío y no se
// repetía: quien entraba o acababa de crear su iglesia no veía sus días de prueba hasta recargar (2026-12-22).
let respuestas = [];
const rpc = vi.fn((nombre) => (nombre === "mi_plan" ? (respuestas.shift() ?? Promise.resolve({ data: null, error: null })) : Promise.resolve({ data: null, error: null })));
vi.mock("../supabaseClient.js", () => ({ supabase: { rpc: (...a) => rpc(...a) } }));
const pedidosDelPlan = () => rpc.mock.calls.filter(([n]) => n === "mi_plan").length;
const bien = (iglesia_id, extra = {}) => Promise.resolve({ data: { iglesia_id, plan: "iglesia", en_prueba: true, ...extra }, error: null });

let planes;
beforeEach(async () => {
  respuestas = []; rpc.mockClear(); vi.resetModules();
  planes = await import("../planes.js");
});

describe("el plan es de quien entró", () => {
  it("si se preguntó sin sesión, se vuelve a preguntar al entrar", async () => {
    respuestas = [Promise.resolve({ data: null, error: { message: "permission denied" } }), bien("ig1")];
    expect(await planes.recargarPlan()).toBe(null); // lo que pasaba al abrir la app sin sesión
    await planes.planDeQuienEntro("mateo", "ig1");
    expect(pedidosDelPlan()).toBe(2);
    respuestas = [bien("ig1", { plan: "gratis" })];
    expect((await planes.recargarPlan()).plan).toBe("gratis");
  });
  it("si la app se abrió con la sesión puesta, no pregunta dos veces", async () => {
    respuestas = [bien("ig1")];
    const primero = planes.recargarPlan();
    await planes.planDeQuienEntro("mateo", "ig1");
    await planes.planDeQuienEntro("mateo", "ig1"); // el perfil se vuelve a leer: nada nuevo
    expect((await primero).iglesia_id).toBe("ig1");
    expect(pedidosDelPlan()).toBe(1);
  });
  it("al salir se olvida, y la siguiente persona recibe el suyo", async () => {
    respuestas = [bien("ig1"), bien("ig2", { plan: "gratis" })];
    await planes.recargarPlan();
    await planes.planDeQuienEntro("mateo", "ig1");
    await planes.planDeQuienEntro(null, null);
    expect(pedidosDelPlan()).toBe(1); // sin nadie adentro no se pregunta
    await planes.planDeQuienEntro("ana", "ig2");
    expect(pedidosDelPlan()).toBe(2);
  });
  it("una respuesta vieja que llega tarde no pisa a la nueva", async () => {
    let soltarVieja;
    respuestas = [new Promise((r) => { soltarVieja = r; }), bien("ig1")];
    const vieja = planes.recargarPlan();
    const nueva = planes.recargarPlan();
    expect((await nueva).iglesia_id).toBe("ig1");
    soltarVieja({ data: null, error: { message: "sin sesión" } });
    expect((await vieja).iglesia_id).toBe("ig1");
  });
});
