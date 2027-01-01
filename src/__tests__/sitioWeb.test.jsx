// @vitest-environment jsdom
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";
vi.mock("../lib/supabaseClient.js", () => ({ supabase: {}, callUsersFunction: vi.fn() }));
import SitioWeb from "../SitioWeb.jsx";
import { CORREO_SOPORTE, WHATSAPP_SOPORTE } from "../lib/soporte.js";
import { MOMENTO_LANZAMIENTO, MOMENTO_CIERRE_LISTA } from "../lib/lanzamiento.js";
import { PLANES } from "../lib/planesDatos.js";
import { datosEstructurados, etiquetasHead, resumenParaRobots, PREGUNTAS, REDES } from "../lib/sitioWebDatos.js";
afterEach(() => { cleanup(); vi.useRealTimers(); });
// Pone el reloj antes o después del lanzamiento oficial (solo la fecha; los setInterval siguen reales).
const reloj = (ms) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(ms); };
const despues = () => reloj(MOMENTO_LANZAMIENTO + 60_000);
const antes = () => reloj(MOMENTO_LANZAMIENTO - (2 * 86400 + 3 * 3600) * 1000);

const abrir = (ruta) => { window.history.pushState({}, "", ruta); return render(<SitioWeb />); };

// Requisitos de Paddle (2026-11-13): términos con Paddle como comerciante registrado y reembolso sin condiciones.
describe("páginas legales para Paddle", () => {
  it("los términos nombran a Paddle como comerciante registrado y al responsable", () => {
    const { container } = abrir("/web/terminos");
    expect(container.textContent).toMatch(/Paddle\.com es el comerciante registrado \(Merchant of Record\)/);
    expect(container.textContent).toMatch(/Eldin Mcfarlane/);
  });
  it("el reembolso es de 14 días para cualquier pago, sin condiciones", () => {
    const { container } = abrir("/web/reembolsos");
    expect(container.textContent).toMatch(/cualquier pago, sea el primero o una renovación/);
    expect(container.textContent).not.toMatch(/no son reembolsables/);
  });
  it("la privacidad nombra a Paddle", () => {
    const { container } = abrir("/web/privacidad");
    expect(container.textContent).toMatch(/Paddle\.com/);
  });
  it("el correo de contacto es el de WorshipFlow", () => {
    expect(CORREO_SOPORTE).toBe("worshipflowiglesia@gmail.com");
    abrir("/web/terminos");
    expect(screen.getAllByText(CORREO_SOPORTE).length).toBeGreaterThan(0);
  });
});

// "Al correr los dólares los subtítulos también se corren": los subtítulos de grupo quedan fijos.
describe("tabla de comparación", () => {
  it("los subtítulos de grupo están en una celda fija a la izquierda", () => {
    abrir("/web/precios");
    const subtitulo = screen.getByRole("columnheader", { name: "Equipo" });
    expect(subtitulo.style.position).toBe("sticky");
    expect(subtitulo.style.left).toBe("0px");
  });
});

// Página de pago: sin token configurado o con un enlace inválido, no abre nada y manda a la app.
describe("página de pago", () => {
  it("con un enlace inválido muestra el aviso y el botón a la app", async () => {
    const { container } = abrir("/web/pagar?plan=gratis");
    await waitFor(() => expect(container.textContent).toMatch(/no es válido o los pagos todavía no están activos/));
    // En las pruebas la dirección es localhost, así que "la app" es "/" (en worshipflowapp.com es app.worshipflowapp.com).
    expect(screen.getAllByText("Abrir la app web").some((el) => el.closest("a")?.getAttribute("href") === "/")).toBe(true);
  });
});

// Paddle no trabaja en Nicaragua, Venezuela, Cuba y Haití (2026-12-05): ahí no se abre Paddle, sale el WhatsApp de soporte.
describe("pago en países sin Paddle", () => {
  const conPais = (pais) => vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ pais }) })));
  afterEach(() => vi.unstubAllGlobals());
  it.each([["NI", "Nicaragua"], ["VE", "Venezuela"], ["CU", "Cuba"], ["HT", "Haití"]])("desde %s muestra el aviso y el WhatsApp", async (codigo, nombre) => {
    conPais(codigo);
    const { container } = abrir("/web/pagar?plan=iglesia&periodo=mensual&iglesia=x");
    await screen.findByText("Pago no disponible en tu país");
    expect(container.textContent).toMatch(/nuestro socio de pagos tiene restricciones/);
    expect(container.textContent).toContain(nombre);
    const a = screen.getByText("Pedir otro método de pago por WhatsApp").closest("a");
    expect(a.getAttribute("href")).toContain(`wa.me/${WHATSAPP_SOPORTE}`);
    expect(container.textContent).not.toMatch(/Paddle\.com/);
  });
  it("desde otro país sigue el pago de siempre", async () => {
    conPais("GT");
    const { container } = abrir("/web/pagar?plan=gratis");
    await waitFor(() => expect(container.textContent).toMatch(/no es válido o los pagos todavía no están activos/));
    expect(screen.queryByText("Pago no disponible en tu país")).toBeNull();
  });
  it("si no se sabe el país, sigue normal", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("sin red"); }));
    const { container } = abrir("/web/pagar?plan=gratis");
    await waitFor(() => expect(container.textContent).toMatch(/no es válido/));
  });
});

// "Al darle pagar al plan sigue enviando a WhatsApp" (2026-11-18): "Elegir plan" lleva a la app con ?planes=1.
describe("botón Elegir plan", () => {
  it("los planes pagados llevan a la app (no a WhatsApp) y ofrecen crear la iglesia a quien no tiene cuenta", () => {
    despues();
    abrir("/web/precios");
    const botones = screen.getAllByText("Elegir plan").map((b) => b.closest("a"));
    expect(botones.length).toBe(3);
    botones.forEach((a) => {
      expect(a.getAttribute("href")).toMatch(/[?&]planes=1$/);
      expect(a.getAttribute("href")).not.toMatch(/wa\.me/);
    });
    expect(screen.getAllByText("Crea tu iglesia").length).toBe(3);
  });
});

// Registro abierto (2026-11-18): el primer botón es "Crear mi iglesia", ya no "Pedir mi código". Desde 2026-12-29 sin "gratis".
describe("registro abierto", () => {
  it("la portada empieza con Crear mi iglesia y lleva al alta en la app", () => {
    despues();
    const { container } = abrir("/web");
    const crear = screen.getAllByText("Crear mi iglesia")[0].closest("a");
    expect(crear.getAttribute("href")).toMatch(/[?&]crear-iglesia$/);
    expect(container.textContent).not.toMatch(/Pedir mi código/);
    expect(container.textContent).not.toMatch(/30 días gratis (del|el) plan Iglesia/);
    expect(container.textContent).toMatch(/Planes desde \$17\.99 al mes/);
    // Sin plan Gratis desde el 2026-12-30.
    expect(container.textContent).not.toMatch(/plan Gratis trae/);
  });
});

// Cuenta regresiva (2026-11-19): antes del lanzamiento se ven precios e información, pero no se crea iglesia.
describe("cuenta regresiva del lanzamiento", () => {
  it("antes del lanzamiento la portada muestra la cuenta y no enlaza al alta", () => {
    antes();
    const { container } = abrir("/web");
    expect(screen.getAllByRole("timer").length).toBeGreaterThan(0);
    expect(container.textContent).toMatch(/Lanzamiento oficial en 2 días, 3 h/);
    expect([...container.querySelectorAll("a")].some((a) => /crear-iglesia/.test(a.getAttribute("href") || ""))).toBe(false);
  });
  it("mientras la lista de espera está abierta, sus botones llevan al formulario", () => {
    reloj(MOMENTO_CIERRE_LISTA - 3600_000);
    abrir("/web");
    const botones = screen.getAllByText(/Únete a la lista de espera/);
    expect(botones.length).toBeGreaterThan(0);
    const enlace = botones[0].closest("a");
    expect(enlace.getAttribute("href")).toMatch(/docs\.google\.com\/forms/);
    expect(enlace.getAttribute("target")).toBe("_blank");
  });
  it("desde el cierre de la lista de espera ya no hay botones de lista ni formulario", () => {
    reloj(MOMENTO_CIERRE_LISTA);
    const { container } = abrir("/web");
    expect(screen.getAllByRole("timer").length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/lista de espera/i);
    expect([...container.querySelectorAll("a")].some((a) => /docs\.google\.com\/forms/.test(a.getAttribute("href") || ""))).toBe(false);
    cleanup();
    const precios = abrir("/web/precios").container;
    expect(precios.textContent).not.toMatch(/lista de espera/i);
    expect(precios.textContent).toMatch(/Disponible desde el/);
  });
  it("antes del lanzamiento los precios se ven completos pero sin botones de pago", () => {
    antes();
    const { container } = abrir("/web/precios");
    expect(container.textContent).toMatch(/\$39\.99/);
    expect(screen.queryAllByText("Elegir plan").length).toBe(0);
    expect([...container.querySelectorAll("a")].some((a) => /planes=1|crear-iglesia/.test(a.getAttribute("href") || ""))).toBe(false);
  });
  it("después del lanzamiento ya no hay cuenta regresiva", () => {
    despues();
    abrir("/web");
    expect(screen.queryAllByRole("timer").length).toBe(0);
  });
});

// Carrusel de la portada (2026-11-20): una ventana por cada función real de la app.
describe("carrusel de funciones en la portada", () => {
  it("muestra todas las funciones y puntos para saltar de una a otra", () => {
    const { container } = abrir("/web");
    const region = container.querySelector('[aria-roledescription="carrusel"]');
    expect(region).toBeTruthy();
    for (const f of ["Culto del domingo", "Modo Músico", "Pantalla de escenario", "Control remoto", "Biblia integrada", "Biblioteca de canciones", "Letras animadas y estilo", "Grupos", "Equipo del culto", "Bosquejo y Modo Predicar"]) {
      expect(region.textContent).toContain(f);
    }
    const puntos = region.querySelectorAll("button.wfc-dot");
    expect(puntos.length).toBe(10);
    // El asistente está escondido en la app (2026-09-30): la web no lo anuncia (Eldin, 2026-12-20).
    expect(region.textContent).not.toContain("Asistente con IA");
    fireEvent.click(puntos[2]);
    expect(puntos[2].getAttribute("aria-current")).toBe("true");
  });
});

// Página para Google y las IAs (2026-11-24, lanzamiento del 30 de noviembre).
describe("página para Google y las IAs", () => {
  it("los precios de los datos para Google salen de los planes reales", () => {
    const app = datosEstructurados().find((d) => d["@type"] === "SoftwareApplication");
    expect(app.offers.map((o) => Number(o.price))).toEqual(PLANES.map((p) => p.precio));
    expect(app.offers.every((o) => o.priceCurrency === "USD")).toBe(true);
    // No hay app en las tiendas: no se anuncia Android ni iOS.
    expect(app.operatingSystem).not.toMatch(/Android|iOS/);
  });
  it("las preguntas van también como FAQ y no prometen cosas que la app no hace", () => {
    const faq = datosEstructurados().find((d) => d["@type"] === "FAQPage");
    expect(faq.mainEntity.length).toBe(PREGUNTAS.length);
    const todo = PREGUNTAS.flat().join(" ");
    expect(todo).not.toMatch(/PayPal|transferencia|1 clic/i);
    // La prueba de 30 días es solo del plan Iglesia.
    expect(todo).not.toMatch(/prueba[^.]*planes de pago/i);
  });
  it("el resumen sin JavaScript trae el título, los precios y las preguntas", () => {
    const html = resumenParaRobots();
    expect(html).toMatch(/<h1>/);
    expect(html).toContain("$17.99 al mes");
    expect(html).toContain(PREGUNTAS[0][0].replace("¿", "¿"));
    expect(etiquetasHead()).toMatch(/application\/ld\+json/);
    expect(etiquetasHead()).toMatch(/meta name="description"/);
  });
  it("las preguntas frecuentes también están en Inicio y las redes en el pie", () => {
    despues();
    const { container } = abrir("/web");
    expect(container.textContent).toContain("¿Qué pasa si el internet de la iglesia falla o es lento?");
    expect(container.textContent).toContain("Letras con fondo transparente para tu transmisión (OBS)");
    expect(container.textContent).toContain("Pagos seguros con Paddle.com");
    for (const r of REDES) expect([...container.querySelectorAll("footer a")].some((a) => a.getAttribute("href") === r.url)).toBe(true);
  });
});

// Tutoriales en video (2026-11-28).
describe("tutoriales en video", () => {
  it("la página trae los 14 videos y no carga YouTube hasta tocarlos", () => {
    const { container } = abrir("/web/tutoriales");
    expect(container.querySelectorAll("button[aria-label^='Ver el video']").length).toBe(14);
    expect(container.querySelector("iframe")).toBeNull();
    fireEvent.click(container.querySelector("button[aria-label^='Ver el video']"));
    expect(container.querySelector("iframe").getAttribute("src")).toMatch(/youtube-nocookie\.com\/embed\/QnhEBc9-FLw/);
  });
  it("Inicio muestra 3 y enlaza a todos", () => {
    const { container } = abrir("/web");
    expect(container.textContent).toContain("Aprende en 1 minuto");
    expect(container.querySelectorAll("button[aria-label^='Ver el video']").length).toBe(3);
  });
});

// Comentarios reales de TikTok (Eldin, 2026-12-08): como texto en la portada, en el HTML para robots y en el JSON-LD.
import { COMENTARIOS } from "../lib/sitioWebDatos.js";
describe("comentarios de usuarios", () => {
  it("salen en la portada con el autor y TikTok", () => {
    const { container } = abrir("/web");
    for (const c of COMENTARIOS) { expect(container.textContent).toContain(c.texto); expect(container.textContent).toContain(c.autor); }
    expect(container.textContent).toMatch(/Comentarios reales en TikTok/);
  });
  it("los leen los robots sin JavaScript y van como Review en los datos para Google, sin calificación inventada", () => {
    const html = resumenParaRobots();
    for (const c of COMENTARIOS) expect(html).toContain(c.autor);
    const app = datosEstructurados().find((d) => d["@type"] === "SoftwareApplication");
    expect(app.review).toHaveLength(COMENTARIOS.length);
    expect(app.review[0]).toMatchObject({ "@type": "Review", author: { "@type": "Person", name: COMENTARIOS[0].autor } });
    expect(JSON.stringify(app)).not.toMatch(/aggregateRating|reviewRating/);
  });
});

// Página de anuncios (Eldin, 2026-12-30): un solo precio, un solo botón, sin plan Gratis, con garantía.
describe("página de anuncios /web/empieza", () => {
  it("ofrece solo el plan Ministerio y el botón lleva a crear la iglesia y luego pagar", () => {
    despues();
    const { container } = abrir("/web/empieza");
    const botones = screen.getAllByText(/EMPEZAR POR \$17\.99\/MES/);
    expect(botones.length).toBe(3);
    botones.forEach((b) => expect(b.closest("a").getAttribute("href")).toMatch(/[?&]crear-iglesia&planes=1&plan=ministerio$/));
    expect(container.textContent).toMatch(/te devolvemos tu dinero/);
    expect(container.textContent).not.toMatch(/plan Gratis/i);
    expect(container.querySelector("nav")).toBeNull();
  });

  it("arriba sale solo el video de portada, que arranca solo y en bucle", () => {
    despues();
    const { container } = abrir("/web/empieza");
    const videos = container.querySelectorAll("video");
    expect(videos.length).toBe(1);
    const v = videos[0];
    expect(v.getAttribute("src")).toBe("/videos/principal.mp4?v=2");
    expect(v.getAttribute("poster")).toBe("/videos/principal.jpg");
    expect(v.loop).toBe(true);
    expect(v.hasAttribute("playsinline")).toBe(true);
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector('[aria-label="Más videos"]')).toBeNull();
    expect(screen.queryByText(/Activar sonido/)).toBeNull();
  });

  it("si el navegador no deja sonar, arranca en silencio con el botón Toca para activar el sonido", async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function () { return this.muted ? Promise.resolve() : Promise.reject(new Error("NotAllowedError")); });
    try {
      despues();
      const { container } = abrir("/web/empieza");
      expect(await screen.findByText(/Toca para activar el sonido/)).toBeTruthy();
      expect(container.querySelector("video").muted).toBe(true);
    } finally {
      play.mockRestore();
    }
  });

  it("el botón fijo de abajo sale solo cuando no se ve ningún botón naranja de la página", async () => {
    const { act } = await import("@testing-library/react");
    let avisar = null;
    const vistos = [];
    vi.stubGlobal("IntersectionObserver", class { constructor(cb) { avisar = cb; } observe(el) { vistos.push(el); } unobserve() {} disconnect() {} takeRecords() { return []; } });
    try {
      despues();
      const { container } = abrir("/web/empieza");
      const fijo = container.querySelector(".ea-fijo");
      expect(fijo.classList.contains("ea-oculto")).toBe(true);
      expect(vistos.length).toBe(2);
      act(() => avisar([{ target: vistos[0], isIntersecting: true }]));
      expect(fijo.classList.contains("ea-oculto")).toBe(true);
      act(() => avisar([{ target: vistos[0], isIntersecting: false }]));
      expect(fijo.classList.contains("ea-oculto")).toBe(false);
      act(() => avisar([{ target: vistos[1], isIntersecting: true }]));
      expect(fijo.classList.contains("ea-oculto")).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("pago tras crear la iglesia", () => {
  it("se recuerda 2 horas y se toma una sola vez", async () => {
    const { recordarPagoTrasCrear, vieneAPagar, tomarPagoTrasCrear } = await import("../lib/pagoTrasCrear.js");
    recordarPagoTrasCrear(1000);
    expect(vieneAPagar(1000 + 60_000)).toBe(true);
    expect(vieneAPagar(1000 + 3 * 3600_000)).toBe(false);
    expect(tomarPagoTrasCrear(2000)).toBe(true);
    expect(tomarPagoTrasCrear(2000)).toBe(false);
  });
});
