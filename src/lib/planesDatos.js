// Planes y cuadro comparativo, sin dependencias (ni Supabase ni React): los usan la app, la página web y
// vite.config.js (datos para Google al publicar). Los límites reales están en la base; ver planes.js.
//
// Precios 2027 sin plan Gratis (Eldin, 2026-12-30, migración 20261230000000_precios_sin_gratis.sql): las iglesias nuevas
// (planes_version 3) no tienen plan Gratis; sin pagar quedan "sin plan" (preparan y ensayan en modo práctica, no
// transmiten). Las que estaban en Gratis lo conservan hasta el 31 de marzo de 2027. La página web y quien elige un plan
// nuevo ven estos. Las iglesias que ya pagan siguen viendo los de su versión (planesDe).
// Límites de los planes de pago: los mismos de la versión 2.
const INCLUYE_BASE = ["Eventos, setlist, roles, confirmaciones y recordatorios", "Biblia en 5 versiones", "Buscar e importar canciones, también desde PDF u otros programas", "Proyección en vivo y TV, con control desde el celular", "Acordes y cambio de tono", "Conecta tu IA (Claude, ChatGPT o Gemini) para ver y armar tus cultos"];
export const PLANES = [
  {
    id: "ministerio", nombre: "Ministerio", precio: 17.99, precioAnual: 179.99, color: "#1F8A73",
    resumen: "Para una iglesia pequeña con su equipo de alabanza y multimedia",
    incluye: ["Hasta 10 miembros", "2 grupos", "Canciones y días en vivo sin límite", "Asistente: 30 preguntas al día", ...INCLUYE_BASE, "Pantalla de escenario y letras para OBS", "Modo Músico, material de la canción y repertorios para ensayar", "Botones de un toque, música y diapositivas con audio", "Usar sin conexión", "Todos los diseños, letras animadas y fondos en movimiento", "Te ayudamos a cargar tus primeras canciones", "Soporte por correo y WhatsApp"],
  },
  {
    id: "crecimiento", nombre: "Crecimiento", precio: 39.99, precioAnual: 399.99, color: "#2F5FA8", destacado: "Más popular",
    resumen: "Para una iglesia con varios cultos, grupos y predicadores",
    incluye: ["Todo lo del plan Ministerio", "Hasta 30 miembros", "6 grupos", "Asistente: 60 preguntas al día", "Finanzas de la iglesia (ofrendas, gastos y recibos)", "Plantillas de eventos", "Importar PowerPoint y PDF al culto", "Bosquejo del predicador y Modo Predicar", "Logo y colores de tu iglesia", "Imagen o video propio de fondo", "Crear letras animadas propias"],
  },
  {
    id: "iglesia", nombre: "Iglesia", precio: 63.99, precioAnual: 639.99, color: "#E8821E",
    resumen: "Toda la iglesia, organizada y sin límites",
    incluye: ["Todo lo del plan Crecimiento", "Miembros y grupos ilimitados", "Asistente: 100 preguntas al día", "Roles y permisos personalizados", "Una llamada para configurarte la app", "Te ayudamos a cargar todas tus canciones", "Soporte prioritario por WhatsApp"],
  },
];

// Lo que se muestra como plan actual de una iglesia sin plan (plan 'gratis' en la base, versión 3 o Gratis vencido).
export const SIN_PLAN = {
  id: "gratis", nombre: "Sin plan", precio: 0, precioAnual: 0, color: "#5661B3",
  resumen: "Prepara tu iglesia y pruébala con 2 transmisiones en modo práctica",
  incluye: ["Hasta 3 miembros", "1 grupo", "Hasta 20 canciones", "2 transmisiones de prueba en modo práctica (con marca de agua)", "Asistente: 5 preguntas al día", "Conecta tu IA (Claude, ChatGPT o Gemini) para ver y armar tus cultos", "Para seguir transmitiendo, elige un plan"],
};

// Planes de la versión 2 (iglesias creadas del 2026-12-28 al 2026-12-30), con su plan Gratis.
export const PLANES_V2 = [
  {
    id: "gratis", nombre: "Gratis", precio: 0, precioAnual: 0, color: "#5661B3",
    resumen: "Para conocer WorshipFlow y probarlo en tu iglesia",
    incluye: ["Hasta 3 miembros", "1 grupo", "Hasta 20 canciones", "2 días en vivo al mes", "Modo práctica sin límite para ensayar (con marca de agua)", "Asistente: 5 preguntas al día", "Eventos, setlist, roles, confirmaciones y recordatorios", "Biblia en 5 versiones", "Buscar e importar canciones, también desde PDF u otros programas", "Proyección en vivo y TV, con control desde el celular", "Acordes y cambio de tono", "Conecta tu IA (Claude, ChatGPT o Gemini) para ver y armar tus cultos", "6 diseños básicos, 3 letras animadas, temas y tipos de letra", "Te ayudamos a cargar tus primeras canciones", "Soporte por correo"],
  },
  {
    id: "ministerio", nombre: "Ministerio", precio: 9.99, precioAnual: 99.99, color: "#1F8A73",
    resumen: "Para una iglesia pequeña con su equipo de alabanza y multimedia",
    incluye: ["Todo lo del plan Gratis", "Hasta 10 miembros", "2 grupos", "Canciones y días en vivo sin límite", "Asistente: 30 preguntas al día", "Pantalla de escenario y letras para OBS", "Modo Músico, material de la canción y repertorios para ensayar", "Botones de un toque, música y diapositivas con audio", "Usar sin conexión", "Todos los diseños, letras animadas y fondos en movimiento", "Soporte por correo y WhatsApp"],
  },
  {
    id: "crecimiento", nombre: "Crecimiento", precio: 24.99, precioAnual: 249, color: "#2F5FA8", destacado: "Más popular",
    resumen: "Para una iglesia con varios cultos, grupos y predicadores",
    incluye: ["Todo lo del plan Ministerio", "Hasta 30 miembros", "6 grupos", "Asistente: 60 preguntas al día", "Finanzas de la iglesia (ofrendas, gastos y recibos)", "Plantillas de eventos", "Importar PowerPoint y PDF al culto", "Bosquejo del predicador y Modo Predicar", "Logo y colores de tu iglesia", "Imagen o video propio de fondo", "Crear letras animadas propias"],
  },
  {
    id: "iglesia", nombre: "Iglesia", precio: 39.99, precioAnual: 399, color: "#E8821E",
    resumen: "Toda la iglesia, organizada y sin límites",
    incluye: ["Todo lo del plan Crecimiento", "Miembros y grupos ilimitados", "Asistente: 100 preguntas al día", "Roles y permisos personalizados", "Una llamada para configurarte la app", "Te ayudamos a cargar todas tus canciones", "Soporte prioritario por WhatsApp"],
  },
];

// Planes de siempre (antes del 2026-12-28), para las iglesias creadas antes: no cambian ni de límites ni de precio.
export const PLANES_V1 = [
  {
    id: "gratis", nombre: "Gratis", precio: 0, precioAnual: 0, color: "#5661B3",
    resumen: "Para empezar a proyectar el domingo",
    incluye: ["Hasta 5 miembros", "Biblia en todas las versiones", "Eventos y setlist", "Proyección en vivo y TV", "Control remoto desde el celular", "Temas de color y tipos de letra", "3 letras animadas básicas", "Hasta 20 canciones", "Buscar canciones en internet e importarlas de Holyrics, ProPresenter, OpenLP o PDF", "Te ayudamos a cargar tus primeras canciones", "1 ministerio"],
  },
  {
    id: "ministerio", nombre: "Ministerio", precio: 9.99, precioAnual: 99.99, color: "#1F8A73",
    resumen: "Para el equipo de alabanza completo",
    incluye: ["Hasta 20 miembros", "Todo lo del plan Gratis", "Canciones ilimitadas", "Modo Músico (acordes, auto-avance, tap tempo)", "Pantalla de escenario y letras para OBS", "Todas las letras animadas y fondos en movimiento", "Galería completa de diseños para diapositivas", "Botones de un solo toque y música en la consola", "Material de la canción (tutoriales y partituras)", "Repertorios para que los músicos ensayen", "Usar sin conexión", "Plantillas de eventos", "Hasta 3 ministerios"],
  },
  {
    id: "crecimiento", nombre: "Crecimiento", precio: 19.99, precioAnual: 199.99, color: "#2F5FA8",
    resumen: "Para verse profesional cada domingo",
    incluye: ["Hasta 50 miembros", "Todo lo del plan Ministerio", "Finanzas de la iglesia (ofrendas, gastos y recibos)", "Importar PowerPoint y PDF al culto", "Bosquejo del predicador y Modo Predicar", "Logo y colores de tu iglesia", "Imagen o video propio de fondo", "Crear letras animadas propias", "Hasta 6 ministerios"],
  },
  {
    id: "iglesia", nombre: "Iglesia", precio: 29.99, precioAnual: 299.99, color: "#E8821E",
    resumen: "Toda la iglesia, organizada y sin límites",
    incluye: ["Miembros ilimitados", "Todo lo del plan Crecimiento", "Roles y permisos personalizados", "Te ayudamos a cargar todas tus canciones", "Ministerios ilimitados", "Soporte prioritario por WhatsApp"],
  },
];

// Los planes que ve una iglesia según su versión (mi_plan().version). Sin versión (página web, sin sesión): los nuevos.
export const planesDe = (version) => (version == null || Number(version) >= 3 ? PLANES : Number(version) < 2 ? PLANES_V1 : PLANES_V2);
// Precios de lanzamiento (Eldin, 2026-12-31): las iglesias de antes (versiones 1 y 2) sin suscripción pueden elegir hasta el
// 31 de marzo de 2027 con los precios del 30 de noviembre ($9.99 / $19.99 / $29.99, los mismos precios de Paddle de la
// versión 1), y se quedan con ese precio mientras mantengan su suscripción. Mismo instante que wf_fin_gratis() en la base.
export const FIN_PRECIO_LANZAMIENTO = "2027-04-01T06:00:00Z";
export const PLANES_LANZAMIENTO = PLANES_V1.filter((p) => p.precio > 0);
// Versión de precios de cada lista (enlace de pago con ?v=).
export const versionDe = (planes) => (planes === PLANES ? 3 : planes === PLANES_V2 ? 2 : 1);
// Los planes que puede ELEGIR una iglesia: la que ya paga (suscripción viva) sigue con los de su versión y su precio; una de
// antes, sin suscripción, hasta el 31 de marzo, los de lanzamiento; todas las demás, los precios nuevos (2026-12-30).
export const planesParaElegir = (plan, ahora = Date.now()) => {
  if (plan?.tiene_suscripcion) return planesDe(plan?.version);
  if (plan && Number(plan.version ?? 1) < 3 && ahora < Date.parse(FIN_PRECIO_LANZAMIENTO)) return PLANES_LANZAMIENTO;
  return PLANES;
};


// Cuadro comparativo de la versión 2 (con Gratis en la primera columna). Valor por plan: true/false o un texto.
export const COMPARATIVO_V2 = [
  { grupo: "Equipo", filas: [
    ["Miembros con cuenta", "3", "10", "30", "Ilimitados"],
    ["Grupos (ministerios)", "1", "2", "6", "Ilimitados"],
    ["Roles, confirmaciones y recordatorios", true, true, true, true],
    ["Roles y permisos personalizados", false, false, false, true],
    ["Finanzas de la iglesia", false, false, true, true],
  ] },
  { grupo: "Canciones y culto", filas: [
    ["Canciones", "20", "Ilimitadas", "Ilimitadas", "Ilimitadas"],
    ["Días en vivo (transmitir el culto)", "2 al mes", "Sin límite", "Sin límite", "Sin límite"],
    ["Modo práctica para ensayar (con marca de agua)", true, true, true, true],
    ["Eventos y setlist", true, true, true, true],
    ["Plantillas de eventos", false, false, true, true],
    ["Biblia (RVR1960, NVI, TLA, DHH, NTV)", true, true, true, true],
    ["Buscar canciones en internet (letra y acordes)", true, true, true, true],
    ["Importar canciones de otros programas (Holyrics, ProPresenter, OpenLP…) o PDF", true, true, true, true],
    ["Importar PowerPoint y PDF al culto", false, false, true, true],
    ["Bosquejo del predicador y Modo Predicar", false, false, true, true],
    ["Asistente (preguntas al día)", "5", "30", "60", "100"],
    ["Conectar tu IA (Claude, ChatGPT o Gemini) para ver y armar tus cultos", true, true, true, true],
  ] },
  { grupo: "Proyección", filas: [
    ["Proyección en vivo y TV", true, true, true, true],
    ["Control remoto desde el celular", true, true, true, true],
    ["Pantalla de escenario (teleprompter)", false, true, true, true],
    ["Letras para transmisión en vivo (OBS, fondo transparente)", false, true, true, true],
    ["Botones de un solo toque", false, true, true, true],
    ["Música y diapositivas con audio", false, true, true, true],
    ["Usar sin conexión", false, true, true, true],
    ["Temas de color y tipos de letra", true, true, true, true],
    ["Diseños listos para diapositivas", "6 básicos", "Todos", "Todos", "Todos"],
    ["Letras animadas", "3 básicas", "Todas", "Todas", "Todas"],
    ["Fondos en movimiento", false, true, true, true],
    ["Imagen o video propio de fondo", false, false, true, true],
    ["Crear letras animadas propias", false, false, true, true],
    ["Logo y colores de tu iglesia", false, false, true, true],
  ] },
  { grupo: "Músicos", filas: [
    ["Acordes y cambio de tono", true, true, true, true],
    ["Modo Músico: auto-avance, tap tempo y dirigir", false, true, true, true],
    ["Material de la canción (tutoriales, partituras y fotos)", false, true, true, true],
    ["Repertorios de canciones para ensayar (sin evento)", false, true, true, true],
  ] },
  { grupo: "Extras", filas: [
    ["Te ayudamos a cargar tus canciones", "Las primeras", "Las primeras", "Las primeras", "Todas"],
    ["Llamada para configurarte la app", false, false, false, true],
    ["Soporte", "Correo", "Correo y WhatsApp", "Correo y WhatsApp", "Prioritario por WhatsApp"],
  ] },
];

// Cuadro de la página de precios: los 3 planes de pago (sin la columna de Gratis ni la fila del modo práctica, que es igual
// en todos). Columnas en el orden de PLANES.
export const COMPARATIVO = COMPARATIVO_V2.map(({ grupo, filas }) => ({
  grupo,
  filas: filas.filter(([nombre]) => !nombre.startsWith("Modo práctica")).map(([nombre, , ...resto]) => [nombre, ...resto]),
}));
