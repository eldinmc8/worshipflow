import { describe, expect, it, vi } from "vitest";
import { borrarTodo, cancelarSuscripciones, clientePaddle, queHacerCon, suscripcionesDeLaIglesia } from "../../../supabase/functions/_shared/borrarIglesia.js";
import { eliminarMiCuenta, eliminarMiIglesia, nombreCoincide } from "../eliminarIglesia.js";
import { confirmacionValida, motivoParaNoBorrar } from "../../../supabase/functions/_shared/borrarCuenta.js";

const llamar = vi.fn(async () => ({ success: true, nombre: "Betel", suscripciones_canceladas: 1 }));
const salir = vi.fn(async () => ({}));
vi.mock("../supabaseClient.js", () => ({ callUsersFunction: (...a) => llamar(...a), supabase: { auth: { signOut: (...a) => salir(...a) } } }));

// Eliminar una iglesia (Eldin, 2027-01-01): primero se cancela su cobro en Paddle y, si eso falla, no se borra nada.
const IGLESIA = { id: "11111111-1111-1111-1111-111111111111", paddle_suscripcion_id: "sub_guardada", cliente_pago_id: "ctm_1" };

// Paddle de mentira: lista del cliente + suscripciones por id. Anota cada llamada.
function paddleFalso({ lista = [], subs = {}, fallaEn = null } = {}) {
  const llamadas = [];
  const fn = async (metodo, ruta, cuerpo) => {
    llamadas.push([metodo, ruta, cuerpo]);
    if (fallaEn && ruta.includes(fallaEn) && metodo !== "GET") throw new Error("Paddle respondió 500");
    if (metodo === "GET" && ruta.startsWith("/subscriptions?")) return lista;
    if (metodo === "GET") return subs[decodeURIComponent(ruta.split("/")[2])] ?? null;
    return {};
  };
  fn.llamadas = llamadas;
  return fn;
}
const cancelaciones = (p) => p.llamadas.filter(([m, r]) => m === "POST" && r.endsWith("/cancel")).map(([, r, c]) => [r, c]);

describe("qué suscripciones son de la iglesia", () => {
  it("la guardada y las que la página de pago marcó con su iglesia, no las de otra iglesia del mismo cliente", () => {
    const lista = [{ id: "sub_guardada" }, { id: "sub_doble", custom_data: { iglesia_id: IGLESIA.id } }, { id: "sub_otra", custom_data: { iglesia_id: "otra" } }];
    expect(suscripcionesDeLaIglesia(IGLESIA, lista).map((s) => s.id)).toEqual(["sub_guardada", "sub_doble"]);
  });
  it("qué hacer con cada una", () => {
    expect(queHacerCon({ status: "active" })).toBe("cancelar");
    expect(queHacerCon({ status: "trialing" })).toBe("cancelar");
    expect(queHacerCon({ status: "past_due" })).toBe("cancelar");
    expect(queHacerCon({ status: "canceled" })).toBe("nada");
    expect(queHacerCon({ status: "active", scheduled_change: { action: "cancel" } })).toBe("nada");
    expect(queHacerCon({ status: "active", scheduled_change: { action: "pause" } })).toBe("quitar_cambio_y_cancelar");
    expect(queHacerCon(null)).toBe("nada");
  });
});

describe("cancelar en Paddle", () => {
  it("cancela de inmediato la guardada y una segunda suscripción de la misma iglesia", async () => {
    const p = paddleFalso({
      lista: [{ id: "sub_guardada" }, { id: "sub_doble", custom_data: { iglesia_id: IGLESIA.id } }, { id: "sub_otra", custom_data: { iglesia_id: "otra" } }],
      subs: { sub_guardada: { status: "active" }, sub_doble: { status: "past_due" }, sub_otra: { status: "active" } },
    });
    expect(await cancelarSuscripciones(IGLESIA, p)).toBe(2);
    expect(cancelaciones(p)).toEqual([
      ["/subscriptions/sub_guardada/cancel", { effective_from: "immediately" }],
      ["/subscriptions/sub_doble/cancel", { effective_from: "immediately" }],
    ]);
  });
  it("no toca una ya cancelada ni una que ya se cancela al final del mes", async () => {
    const p = paddleFalso({ subs: { sub_guardada: { status: "active", scheduled_change: { action: "cancel" } } } });
    expect(await cancelarSuscripciones(IGLESIA, p)).toBe(0);
    const p2 = paddleFalso({ subs: { sub_guardada: { status: "canceled" } } });
    expect(await cancelarSuscripciones(IGLESIA, p2)).toBe(0);
    expect(cancelaciones(p2)).toEqual([]);
  });
  it("si tiene una pausa programada, la quita antes de cancelar", async () => {
    const p = paddleFalso({ subs: { sub_guardada: { status: "active", scheduled_change: { action: "pause" } } } });
    await cancelarSuscripciones(IGLESIA, p);
    const pasos = p.llamadas.filter(([m]) => m !== "GET").map(([m, r, c]) => [m, r, c]);
    expect(pasos).toEqual([["PATCH", "/subscriptions/sub_guardada", { scheduled_change: null }], ["POST", "/subscriptions/sub_guardada/cancel", { effective_from: "immediately" }]]);
  });
  it("una iglesia sin cobro no llama a Paddle", async () => {
    const p = paddleFalso();
    expect(await cancelarSuscripciones({ id: IGLESIA.id, paddle_suscripcion_id: null, cliente_pago_id: null }, p)).toBe(0);
    expect(p.llamadas).toEqual([]);
    expect(await cancelarSuscripciones({ id: IGLESIA.id }, null)).toBe(0);
  });
  it("si Paddle falla o no hay llave y la iglesia paga, lanza error (y así no se borra nada)", async () => {
    await expect(cancelarSuscripciones(IGLESIA, paddleFalso({ subs: { sub_guardada: { status: "active" } }, fallaEn: "sub_guardada" }))).rejects.toThrow();
    await expect(cancelarSuscripciones(IGLESIA, null)).rejects.toThrow(/no están configurados/);
  });
  it("el cliente de Paddle usa el sitio real solo con llave real", async () => {
    const pedir = vi.fn(async () => ({ ok: true, json: async () => ({ data: { ok: 1 } }) }));
    await clientePaddle("pdl_live_x", pedir)("GET", "/subscriptions/s");
    await clientePaddle("pdl_sdbx_x", pedir)("GET", "/subscriptions/s");
    expect(pedir.mock.calls.map((c) => c[0])).toEqual(["https://api.paddle.com/subscriptions/s", "https://sandbox-api.paddle.com/subscriptions/s"]);
    expect(clientePaddle("")).toBeNull();
    const malo = vi.fn(async () => ({ ok: false, status: 400, json: async () => ({ error: { detail: "no se puede" } }) }));
    await expect(clientePaddle("pdl_live_x", malo)("POST", "/x")).rejects.toThrow("no se puede");
  });
});

describe("borrar todo lo de la iglesia", () => {
  function baseFalsa({ errorIglesia = null } = {}) {
    const hecho = { quitados: [], iglesiaBorrada: null, cuentas: [] };
    const admin = {
      storage: {
        listBuckets: async () => ({ data: [{ id: "fondos" }] }),
        from: () => ({
          list: async (carpeta) => ({ data: carpeta === IGLESIA.id ? [{ name: "a.jpg", id: "1" }, { name: "sub", id: null }] : carpeta.endsWith("/sub") ? [{ name: "b.jpg", id: "2" }] : [] }),
          remove: async (rutas) => { hecho.quitados.push(...rutas); return { error: null }; },
        }),
      },
      from: () => ({ delete: () => ({ eq: async (_c, id) => { hecho.iglesiaBorrada = id; return { error: errorIglesia }; } }) }),
      auth: { admin: { deleteUser: async (id) => { hecho.cuentas.push(id); return { error: id === "u3" ? { message: "User not found" } : null }; } } },
    };
    return { admin, hecho };
  }
  it("borra archivos (también en subcarpetas), la iglesia y las cuentas", async () => {
    const { admin, hecho } = baseFalsa();
    const r = await borrarTodo(admin, IGLESIA.id, ["u1", "u2", "u3"]);
    expect(hecho.quitados).toEqual([`${IGLESIA.id}/a.jpg`, `${IGLESIA.id}/sub/b.jpg`]);
    expect(hecho.iglesiaBorrada).toBe(IGLESIA.id);
    expect(hecho.cuentas).toEqual(["u1", "u2", "u3"]);
    expect(r).toEqual({ archivos: 2, cuentas: 3, fallidas: [] });
  });
  it("si la iglesia no se pudo borrar, no borra las cuentas", async () => {
    const { admin, hecho } = baseFalsa({ errorIglesia: { message: "fk" } });
    await expect(borrarTodo(admin, IGLESIA.id, ["u1"])).rejects.toThrow(/No se pudo borrar/);
    expect(hecho.cuentas).toEqual([]);
  });
});

describe("confirmar escribiendo el nombre", () => {
  it("no se fija en mayúsculas ni espacios de más", () => {
    expect(nombreCoincide("  iglesia  betel ", "Iglesia Betel")).toBe(true);
    expect(nombreCoincide("Iglesia Bete", "Iglesia Betel")).toBe(false);
    expect(nombreCoincide("", "")).toBe(false);
  });
});

describe("eliminar mi iglesia desde la app", () => {
  it("manda el nombre guardado a eliminar-mi-iglesia y cierra la sesión de este equipo", async () => {
    const r = await eliminarMiIglesia("  Betel ");
    expect(llamar).toHaveBeenCalledWith("eliminar-mi-iglesia", { confirmacion: "Betel" });
    expect(salir).toHaveBeenCalledWith({ scope: "local" });
    expect(r.suscripciones_canceladas).toBe(1);
  });
  it("si el servidor dice que no, no cierra la sesión y pasa el error", async () => {
    llamar.mockRejectedValueOnce(new Error("El nombre escrito no coincide"));
    salir.mockClear();
    await expect(eliminarMiIglesia("Betel")).rejects.toThrow("no coincide");
    expect(salir).not.toHaveBeenCalled();
  });
});

describe("eliminar mi cuenta", () => {
  it("cualquiera puede irse; un administrador solo si queda otro", () => {
    expect(motivoParaNoBorrar({ yo: { iglesia_id: "i", rol: "miembro" } })).toBeNull();
    expect(motivoParaNoBorrar({ yo: null })).toBeNull();
    expect(motivoParaNoBorrar({ yo: { iglesia_id: "i", rol: "admin" }, otrosAdmins: 1, otrosMiembros: 4 })).toBeNull();
    expect(motivoParaNoBorrar({ yo: { iglesia_id: "i", rol: "admin" }, otrosAdmins: 0, otrosMiembros: 4 })).toMatch(/único administrador/);
    expect(motivoParaNoBorrar({ yo: { iglesia_id: "i", rol: "admin" }, otrosAdmins: 0, otrosMiembros: 0 })).toMatch(/Eliminar mi iglesia/);
    expect(motivoParaNoBorrar({ yo: { iglesia_id: "i", rol: "miembro" }, esSuper: true })).toMatch(/plataforma/);
  });
  it("se confirma escribiendo ELIMINAR, sin fijarse en mayúsculas", () => {
    expect(confirmacionValida(" eliminar ")).toBe(true);
    expect(confirmacionValida("borrar")).toBe(false);
  });
  it("manda la palabra a eliminar-mi-cuenta y cierra la sesión", async () => {
    salir.mockClear();
    await eliminarMiCuenta("eliminar");
    expect(llamar).toHaveBeenLastCalledWith("eliminar-mi-cuenta", { confirmacion: "eliminar" });
    expect(salir).toHaveBeenCalledWith({ scope: "local" });
  });
});
