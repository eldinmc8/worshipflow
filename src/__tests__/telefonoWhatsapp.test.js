import { describe, it, expect } from "vitest";
import { armarTelefono, paisSugerido, separarTelefono, mostrarTelefono, enlaceWhatsApp, telefonoValido, PAISES_TELEFONO, mensajeBienvenidaWhatsApp } from "../lib/telefonoWhatsapp.js";

describe("WhatsApp al crear la iglesia", () => {
  it("la lista de países está en orden alfabético", () => {
    const nombres = PAISES_TELEFONO.map((p) => p.nombre);
    expect([...nombres].sort((a, b) => a.localeCompare(b, "es"))).toEqual(nombres);
  });

  it("sugiere el país por la zona horaria o el idioma", () => {
    expect(paisSugerido("America/Guatemala")).toBe("GT");
    expect(paisSugerido("Etc/GMT+6")).toBe("GT");
    expect(paisSugerido("America/Argentina/Cordoba")).toBe("AR");
    expect(paisSugerido("America/Indiana/Indianapolis")).toBe("US");
    expect(paisSugerido("Asia/Tokyo", "es-MX")).toBe("MX");
    expect(paisSugerido("Asia/Tokyo", "ja")).toBe("");
  });

  it("arma el número completo con espacios, guiones, 0 de adelante o el código repetido", () => {
    expect(armarTelefono("GT", "3981 6407")).toEqual({ telefono: "+50239816407" });
    expect(armarTelefono("GT", "502 3981-6407")).toEqual({ telefono: "+50239816407" });
    expect(armarTelefono("VE", "0414-123-4567")).toEqual({ telefono: "+584141234567" });
    expect(armarTelefono("US", "1 (202) 555-0123")).toEqual({ telefono: "+12025550123" });
    expect(armarTelefono("GT", "+52 55 1234 5678")).toEqual({ telefono: "+525512345678" });
    expect(armarTelefono("GT", "0052 55 1234 5678")).toEqual({ telefono: "+525512345678" });
  });

  it("avisa si falta o está mal", () => {
    expect(armarTelefono("GT", "").error).toMatch(/Escribe/);
    expect(armarTelefono("", "39816407").error).toMatch(/país/);
    expect(armarTelefono("GT", "398164").error).toMatch(/8 dígitos/);
    expect(armarTelefono("GT", "+50").error).toMatch(/incompleto/);
  });

  it("separa, muestra y enlaza", () => {
    expect(separarTelefono("+50239816407")).toEqual({ pais: "GT", numero: "39816407" });
    expect(separarTelefono("+18095551234", "DO")).toEqual({ pais: "DO", numero: "8095551234" });
    expect(mostrarTelefono("+50239816407")).toBe("+502 3981 6407");
    expect(enlaceWhatsApp("+50239816407", "Hola")).toBe("https://wa.me/50239816407?text=Hola");
    expect(telefonoValido("+50239816407")).toBe(true);
    expect(telefonoValido("50239816407")).toBe(false);
    expect(mensajeBienvenidaWhatsApp("María López", "Fe y Esperanza")).toMatch(/^Hola María, soy Eldin/);
  });
});
