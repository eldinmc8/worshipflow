import { describe, it, expect, vi } from "vitest";
import { armarCorreoBienvenida, cuadroPlan, enviarBienvenidaIglesia, PASOS_BIENVENIDA, EQUIPO_BIENVENIDA, REMITENTE_BIENVENIDA, RESPONDER_A_BIENVENIDA } from "../../supabase/functions/_shared/correoBienvenida.js";
import { TODOS_TUTORIALES } from "../lib/videosTutoriales.js";

describe("correo de bienvenida", () => {
  it("usa solo videos que están en la página de tutoriales", () => {
    const ids = new Set(TODOS_TUTORIALES.map((v) => v.id));
    const usados = [...PASOS_BIENVENIDA.flatMap((p) => p.videos.map((v) => v[0])), ...EQUIPO_BIENVENIDA.map((e) => e.video[0])];
    for (const id of usados) expect(ids.has(id)).toBe(true);
  });

  it("saluda por el primer nombre y escapa el nombre de la iglesia", () => {
    const c = armarCorreoBienvenida({ nombre: "Daniel Pérez", iglesia: "Fe <y> Vida", plan: "gratis" });
    expect(c.asunto).toBe("¡Bienvenidos a WorshipFlow, Fe <y> Vida! Tu guía para empezar");
    expect(c.html).toContain("¡Te damos la bienvenida, Daniel!");
    expect(c.html).toContain("Fe &lt;y&gt; Vida");
    expect(c.html).not.toContain("Fe <y> Vida");
    expect(c.texto).toContain("https://www.youtube.com/shorts/VDZtfADkb90");
    expect(c.texto).not.toMatch(/<b>/);
  });

  it("el cuadro del plan cambia según el plan y el beneficio", () => {
    const ahora = Date.parse("2026-12-01");
    expect(cuadroPlan({ plan: "gratis" }, ahora).titulo).toMatch(/plan Gratis/);
    expect(cuadroPlan({ plan: "iglesia" }, ahora).titulo).toBe("Tu iglesia tiene el plan Iglesia");
    expect(cuadroPlan({ plan: "iglesia", enPrueba: true, planVence: new Date(ahora + 14 * 86400000).toISOString() }, ahora).titulo).toBe("Tienes 14 días del plan Iglesia completo, gratis");
    expect(cuadroPlan({ plan: "iglesia", enPrueba: true, planVence: new Date(ahora + 14 * 86400000).toISOString(), grupoBeneficio: "fase_1", beneficioPlazoHasta: "2099-01-01" }, ahora).enlace[0]).toContain("?suscribirse");
    expect(cuadroPlan({ plan: "gratis" }, ahora).texto).not.toMatch(/tarjeta/);
    expect(cuadroPlan({ plan: "gratis" }, ahora).texto).toMatch(/5 miembros/);
    expect(cuadroPlan({ plan: "gratis", version: 2 }, ahora).texto).toMatch(/3 miembros y 2 días en vivo/);
    expect(cuadroPlan({ plan: "gratis", grupoBeneficio: "fase_1", beneficioPlazoHasta: "2027-01-01" }, ahora).enlace[0]).toContain("?suscribirse");
    expect(cuadroPlan({ plan: "gratis", grupoBeneficio: "fase_1", beneficioPlazoHasta: "2026-11-01" }, ahora).titulo).toMatch(/plan Gratis/);
    expect(cuadroPlan({ plan: "gratis", grupoBeneficio: "fase_1", beneficioActivadoEn: "2026-11-20" }, ahora).titulo).toMatch(/plan Gratis/);
  });
});

// Simula lo mínimo de supabase-js que usa enviarBienvenidaIglesia.
function baseFalsa({ iglesia, admins = [{ email: "pastor@x.com", nombre: "Ana" }] }) {
  const estado = { iglesia: { ...iglesia }, updates: [] };
  const consulta = (tabla) => {
    const q = { filtros: {}, cambio: null };
    const api = {
      select: () => api, order: () => api, limit: () => api,
      eq: (c, v) => { q.filtros[c] = v; return api; },
      is: (c, v) => { q.filtros["is_" + c] = v; return api; },
      update: (cambio) => { q.cambio = cambio; return api; },
      maybeSingle: async () => ({ data: estado.iglesia }),
      then: (res) => {
        if (tabla === "usuarios") return res({ data: admins });
        estado.updates.push(q.cambio);
        if ("is_bienvenida_enviada_en" in q.filtros && estado.iglesia.bienvenida_enviada_en) return res({ data: [] });
        estado.iglesia.bienvenida_enviada_en = q.cambio.bienvenida_enviada_en;
        return res({ data: [{ id: "1" }] });
      },
    };
    return api;
  };
  return { estado, admin: { from: consulta } };
}

describe("enviarBienvenidaIglesia", () => {
  it("manda una sola vez, desde acceso@ con respuesta a worshipflowiglesia@gmail.com", async () => {
    const { admin, estado } = baseFalsa({ iglesia: { id: "1", nombre: "Vida", plan: "gratis", bienvenida_enviada_en: null } });
    const fetchFn = vi.fn(async () => ({ ok: true, text: async () => "" }));
    expect(await enviarBienvenidaIglesia(admin, "1", "k", fetchFn)).toBe("enviado");
    const cuerpo = JSON.parse(fetchFn.mock.calls[0][1].body);
    expect(cuerpo.from).toBe(REMITENTE_BIENVENIDA);
    expect(cuerpo.from).toContain("acceso@worshipflowapp.com");
    expect(cuerpo.reply_to).toBe(RESPONDER_A_BIENVENIDA);
    expect(cuerpo.to).toEqual(["pastor@x.com"]);
    expect(estado.iglesia.bienvenida_enviada_en).toBeTruthy();
    expect(await enviarBienvenidaIglesia(admin, "1", "k", fetchFn)).toBe("ya_enviado");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("si Resend falla, libera la marca para poder reintentar", async () => {
    const { admin, estado } = baseFalsa({ iglesia: { id: "1", nombre: "Vida", plan: "gratis", bienvenida_enviada_en: null } });
    const fetchFn = vi.fn(async () => ({ ok: false, status: 500, text: async () => "mal" }));
    await expect(enviarBienvenidaIglesia(admin, "1", "k", fetchFn)).rejects.toThrow("Resend 500");
    expect(estado.iglesia.bienvenida_enviada_en).toBeNull();
  });

  it("sin admin activo no manda nada", async () => {
    const { admin } = baseFalsa({ iglesia: { id: "1", nombre: "Vida", bienvenida_enviada_en: null }, admins: [] });
    const fetchFn = vi.fn();
    expect(await enviarBienvenidaIglesia(admin, "1", "k", fetchFn)).toBe("sin_admin");
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
