// Página de venta para los anuncios pagados (Eldin, 2026-12-30): worshipflowapp.com/web/empieza.
// Inspirada en una página de venta tipo Skool: arriba un video que se reproduce solo, una fila de videos cortos,
// UN precio y UN botón, la garantía de 14 días, prueba y reseñas reales. Sin plan Gratis en esta página
// (desde el 2026-12-30 ya no hay plan Gratis en ningún lado).
//
// CÓMO PONER LOS VIDEOS
// 1. Copiar los archivos a public/videos/ (MP4, H.264; se recomienda menos de 8 MB cada uno):
//      principal.mp4  → horizontal 16:9, 30 a 60 segundos, con subtítulos (arranca sin sonido).
//      principal.jpg  → la imagen que se ve mientras carga (un cuadro del video).
//      corto-1.mp4 … corto-5.mp4 y corto-1.jpg … → 10 a 20 segundos cada uno.
// 2. Llenar VIDEO_PRINCIPAL y VIDEOS_CORTOS abajo con esas rutas.
// Mientras estén vacíos, la página usa los tutoriales de YouTube que ya existen (se reproducen al tocarlos).
// Los navegadores solo dejan que un video arranque solo si está en silencio. Sin botón de sonido (Eldin, 2026-12-31).
import { TODOS_TUTORIALES } from "./videosTutoriales.js";

// Video de portada (Eldin, 2026-12-31): por ahora el único de la página. Hecho con IA, 45 s, 720p sin audio (~2.8 MB): siempre se ve en silencio.
// Para agregar más: ponerlos en VIDEOS_CORTOS y la fila de miniaturas aparece sola.
export const VIDEO_PRINCIPAL = { mp4: "/videos/principal.mp4", poster: "/videos/principal.jpg", titulo: "Todo el culto en un solo lugar" };

// Ejemplo: [{ mp4: "/videos/corto-1.mp4", poster: "/videos/corto-1.jpg", titulo: "Proyecta desde el celular" }, …]
export const VIDEOS_CORTOS = [];

// Mientras no haya videos propios: tutoriales reales de YouTube (Shorts verticales).
const RESPALDO = ["nfbdwABIyEw", "QnhEBc9-FLw", "kBFEUZ3Mimk", "UJ9j0TZZASo", "VDZtfADkb90"];
export const videosDeLaPagina = () => {
  const propios = [VIDEO_PRINCIPAL, ...VIDEOS_CORTOS].filter((v) => v && v.mp4);
  if (propios.length) return propios;
  return RESPALDO.map((id) => TODOS_TUTORIALES.find((v) => v.id === id)).filter(Boolean).map((v) => ({ youtube: v.id, titulo: v.titulo }));
};

// El único plan que se ofrece en esta página.
export const PLAN_ANUNCIO = "ministerio";
