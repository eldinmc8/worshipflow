// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { origenDeDireccion, guardarOrigenDeLaDireccion, leerOrigen, conOrigen } from "../lib/origenVisita.js";

describe("origen de la visita (enlaces marcados)", () => {
  beforeEach(() => localStorage.clear());

  it("lee utm_source, utm_medium y utm_campaign", () => {
    expect(origenDeDireccion("?utm_source=tiktok&utm_medium=perfil&utm_campaign=bio&otra=1"))
      .toEqual({ utm_source: "tiktok", utm_medium: "perfil", utm_campaign: "bio" });
  });

  it("sin parámetros no guarda nada", () => {
    expect(origenDeDireccion("?crear-iglesia")).toBeNull();
    guardarOrigenDeLaDireccion("?crear-iglesia");
    expect(leerOrigen()).toBeNull();
  });

  it("un clic de anuncio sin enlace marcado dice al menos la red", () => {
    expect(origenDeDireccion("?ttclid=abc").utm_source).toBe("tiktok");
    expect(origenDeDireccion("?fbclid=xyz").utm_source).toBe("meta");
  });

  it("se guarda 30 días y la visita marcada más reciente es la que cuenta", () => {
    guardarOrigenDeLaDireccion("?utm_source=facebook", 1000);
    guardarOrigenDeLaDireccion("?utm_source=instagram&utm_medium=perfil", 2000);
    guardarOrigenDeLaDireccion("", 3000); // una visita sin marcar no borra lo anterior
    expect(leerOrigen(4000)).toEqual({ utm_source: "instagram", utm_medium: "perfil" });
    expect(leerOrigen(2000 + 31 * 24 * 60 * 60 * 1000)).toBeNull();
  });

  it("pasa el origen al enlace de la app sin pisar lo que ya trae", () => {
    guardarOrigenDeLaDireccion("?utm_source=whatsapp&utm_campaign=lanzamiento enero", 1000);
    expect(conOrigen("https://app.worshipflowapp.com/?crear-iglesia&planes=1", 2000))
      .toBe("https://app.worshipflowapp.com/?crear-iglesia&planes=1&utm_source=whatsapp&utm_campaign=lanzamiento%20enero");
    expect(conOrigen("https://app.worshipflowapp.com/?crear-iglesia&utm_source=otro", 2000))
      .toBe("https://app.worshipflowapp.com/?crear-iglesia&utm_source=otro&utm_campaign=lanzamiento%20enero");
  });

  it("sin origen guardado el enlace queda igual", () => {
    expect(conOrigen("https://app.worshipflowapp.com/?crear-iglesia")).toBe("https://app.worshipflowapp.com/?crear-iglesia");
  });

  it("corta valores largos", () => {
    expect(origenDeDireccion("?utm_campaign=" + "x".repeat(300)).utm_campaign).toHaveLength(100);
  });
});
