// Videos tutoriales (YouTube Shorts) de la página web pública (pedido de Eldin, 2026-11-28).
// Para agregar uno: ponerlo en el grupo que toca con su `id` (lo que va después de /shorts/ en el enlace).
// Los grupos y los videos van en el orden en que se muestran.
export const GRUPOS_TUTORIALES = [
  {
    nombre: "Para empezar",
    para: "Pastor o encargado de la iglesia",
    videos: [
      { id: "QnhEBc9-FLw", titulo: "Crear una iglesia desde el celular" },
      { id: "VDZtfADkb90", titulo: "Cómo instalar la app de WorshipFlow" },
      { id: "kBFEUZ3Mimk", titulo: "Invita a tu equipo a tu iglesia" },
      { id: "UJ9j0TZZASo", titulo: "Organizar grupos ministeriales" },
      { id: "yMcJjtS_y9k", titulo: "Cómo usar plantillas de cultos" },
      { id: "ckA4SaZcd0I", titulo: "Eventos, grupos y alertas" },
    ],
  },
  {
    nombre: "Líder de alabanza",
    para: "Quien arma el setlist y los equipos",
    videos: [
      { id: "TMReTl_FJBc", titulo: "Cómo agregar canciones a WorshipFlow" },
      { id: "J98U--i1gq8", titulo: "Armando el setlist y asignando roles de alabanza" },
    ],
  },
  {
    nombre: "Músico",
    para: "Acordes, tonos y ensayo",
    videos: [{ id: "ftBr5FwkdVE", titulo: "Guía de WorshipFlow para el músico" }],
  },
  {
    nombre: "Predicador y maestros",
    para: "Bosquejos y escuela dominical",
    videos: [
      { id: "ItZKRjGUMSo", titulo: "Ingresando el bosquejo a WorshipFlow" },
      { id: "caTOR_xYco0", titulo: "La maestra de escuela dominical" },
    ],
  },
  {
    nombre: "Multimedia",
    para: "Pantallas y proyección del domingo",
    videos: [
      { id: "NPKCCjuh3ek", titulo: "Multimedia se prepara para el domingo" },
      { id: "9MQxBvSmv78", titulo: "Conectando las pantallas" },
      { id: "nfbdwABIyEw", titulo: "El culto en vivo" },
    ],
  },
];

export const TODOS_TUTORIALES = GRUPOS_TUTORIALES.flatMap((g) => g.videos);
// Los 3 que salen en la franja de Inicio.
export const TUTORIALES_INICIO = ["QnhEBc9-FLw", "VDZtfADkb90", "nfbdwABIyEw"].map((id) => TODOS_TUTORIALES.find((v) => v.id === id));

export const fotoTutorial = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
// youtube-nocookie: no deja cookies de YouTube hasta que la persona toca el video.
export const reproductorTutorial = (id) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&modestbranding=1`;
