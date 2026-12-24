// Dictar en vez de escribir. Usa el dictado del navegador; donde no hay (Firefox) o no deja (algunos iPhone con la app
// instalada) no se muestra el botón: queda el micrófono del teclado.
import { useEffect, useRef, useState } from "react";

const reconocedor = () => (typeof window === "undefined" ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);
const idioma = () => (/^es\b/i.test(navigator.language || "") ? navigator.language : "es-MX");
const NO_DEJA = ["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"];

// alOir(texto): lo que va dictando (cambia mientras habla). Se detiene solo al callarse. Devuelve { hay, oyendo, aviso,
// empezar, parar }.
export function useDictado(alOir) {
  const [hay, setHay] = useState(() => !!reconocedor());
  const [oyendo, setOyendo] = useState(false);
  const [aviso, setAviso] = useState("");
  const enCurso = useRef(null);
  useEffect(() => () => enCurso.current?.abort(), []);

  const empezar = () => {
    const Reconocedor = reconocedor();
    if (!Reconocedor || enCurso.current) return;
    const r = new Reconocedor();
    r.lang = idioma(); r.interimResults = true; r.continuous = false;
    r.onresult = (e) => alOir(Array.from(e.results, (x) => x[0].transcript).join(" ").replace(/\s+/g, " ").trim());
    r.onerror = (e) => {
      if (NO_DEJA.includes(e.error)) { setHay(false); setAviso("Aquí no puedo usar el micrófono. Usa el de tu teclado."); }
      else if (e.error === "no-speech") setAviso("No te oí. Toca el micrófono y habla.");
      else if (e.error === "network") setAviso("Para dictar necesito internet.");
    };
    r.onend = () => { enCurso.current = null; setOyendo(false); };
    try { r.start(); } catch { return; }
    enCurso.current = r;
    setAviso(""); setOyendo(true);
  };
  const parar = () => enCurso.current?.stop();
  return { hay, oyendo, aviso, empezar, parar };
}
