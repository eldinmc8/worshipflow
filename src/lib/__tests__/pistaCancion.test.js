import { describe, expect, it } from "vitest";
import { idDeYoutube, inicioDeYoutube, avisoEnlacePista, normalizarPista, pistaDeCancion, itemDeDiapositivaCancion, clavePista, formatoTiempo } from "../pistaCancion.js";
import { nombreDeAudio } from "../audioCulto.js";

describe("pista de una canción", () => {
  it("reconoce los enlaces de YouTube", () => {
    expect(idDeYoutube("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(idDeYoutube("https://youtu.be/dQw4w9WgXcQ?si=abc")).toBe("dQw4w9WgXcQ");
    expect(idDeYoutube("https://www.youtube.com/watch?list=x&v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(idDeYoutube("https://youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(idDeYoutube("https://music.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(idDeYoutube("https://a.com/pista.mp3")).toBeNull();
    expect(inicioDeYoutube("https://youtu.be/dQw4w9WgXcQ?t=90")).toBe(90);
    expect(inicioDeYoutube("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s")).toBe(90);
    expect(inicioDeYoutube("https://youtu.be/dQw4w9WgXcQ")).toBe(0);
  });

  it("acepta YouTube y MP3, rechaza Spotify y Drive", () => {
    expect(avisoEnlacePista("https://youtu.be/dQw4w9WgXcQ").ok).toBe(true);
    expect(avisoEnlacePista("https://a.com/pista.mp3").ok).toBe(true);
    expect(avisoEnlacePista("https://www.youtube.com/@canal").ok).toBe(false);
    expect(avisoEnlacePista("https://open.spotify.com/track/1").ok).toBe(false);
    expect(avisoEnlacePista("https://drive.google.com/file/d/1").ok).toBe(false);
    expect(avisoEnlacePista("pista.mp3").ok).toBe(false);
    expect(avisoEnlacePista("")).toBeNull();
  });

  it("guarda solo una pista válida", () => {
    expect(normalizarPista({ url: " https://youtu.be/dQw4w9WgXcQ ", autoplay: 1 })).toEqual({ url: "https://youtu.be/dQw4w9WgXcQ", nombre: "", autoplay: true, repetir: false });
    expect(normalizarPista({ url: "https://open.spotify.com/track/1" })).toBeNull();
    expect(normalizarPista(null)).toBeNull();
    expect(pistaDeCancion({ pista: { url: "https://a.com/x.mp3", repetir: true } }).repetir).toBe(true);
    expect(pistaDeCancion({ title: "Sin pista" })).toBeNull();
  });

  it("sabe a qué elemento del culto pertenece una diapositiva de canción", () => {
    expect(itemDeDiapositivaCancion("3f2a-77b1-9c-0-2")).toBe("3f2a-77b1-9c");
    expect(itemDeDiapositivaCancion("item12-10-0")).toBe("item12");
    expect(clavePista("a", "u")).toBe("pista|a|u");
  });

  it("muestra el tiempo y el nombre", () => {
    expect(formatoTiempo(65)).toBe("1:05");
    expect(formatoTiempo(3725)).toBe("1:02:05");
    expect(nombreDeAudio("https://youtu.be/dQw4w9WgXcQ")).toBe("Video de YouTube");
  });
});
