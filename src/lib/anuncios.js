// Medición de anuncios (Eldin, 2026-12-29, para la pauta pagada de enero 2027): pixel de Meta (Facebook/Instagram) y
// pixel de TikTok. Sirven para saber qué anuncio trae iglesias que se registran y que pagan, y para que Meta y
// TikTok aprendan a mostrar los anuncios a iglesias parecidas.
//
// Se prenden SOLOS cuando existen las variables en Vercel (Settings → Environment Variables):
//   VITE_META_PIXEL_ID    (número del pixel en el Administrador de eventos de Meta)
//   VITE_TIKTOK_PIXEL_ID  (código del pixel en TikTok Ads Manager → Herramientas → Eventos)
// Sin esas variables no se carga nada de Meta ni de TikTok: la página queda igual que antes.
//
// Dónde se cargan: solo en la página web (worshipflowapp.com) y en el momento exacto de crear la iglesia o de pagar.
// Nunca dentro de la app de la iglesia (canciones, miembros, finanzas): ahí no se manda nada a Meta ni a TikTok.
// Eventos que se mandan: visita a la página, "creó su iglesia", "empezó un mes gratis con tarjeta" y "pagó un plan"
// (con el monto en USD). No se manda el nombre de la iglesia, ni el correo, ni el teléfono.

const META_ID = (import.meta.env?.VITE_META_PIXEL_ID || "").trim();
const TIKTOK_ID = (import.meta.env?.VITE_TIKTOK_PIXEL_ID || "").trim();

export const anunciosActivos = () => Boolean(META_ID || TIKTOK_ID);

// Los pixeles prendidos, en palabras (para la política de privacidad: nombrar solo los que de verdad se usan).
export function pixelesActivos() {
  const p = [];
  if (META_ID) p.push("el pixel de Meta (Facebook e Instagram)");
  if (TIKTOK_ID) p.push("el pixel de TikTok");
  return p.join(" y ");
}

let cargados = false;

function cargarMeta(id) {
  /* eslint-disable */
  // Código base oficial del pixel de Meta.
  !function (f, b, e, v, n, t, s) {
    if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = []; t = b.createElement(e); t.async = !0;
    t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
  }(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
  /* eslint-enable */
  window.fbq("init", id);
}

function cargarTikTok(id) {
  /* eslint-disable */
  // Código base oficial del pixel de TikTok.
  !function (w, d, t) {
    w.TiktokAnalyticsObject = t; var ttq = w[t] = w[t] || [];
    ttq.methods = ["page", "track", "identify", "instances", "debug", "on", "off", "once", "ready", "alias", "group", "enableCookie", "disableCookie", "holdConsent", "revokeConsent", "grantConsent"];
    ttq.setAndDefer = function (t, e) { t[e] = function () { t.push([e].concat(Array.prototype.slice.call(arguments, 0))); }; };
    for (var i = 0; i < ttq.methods.length; i++) ttq.setAndDefer(ttq, ttq.methods[i]);
    ttq.instance = function (t) { for (var e = ttq._i[t] || [], n = 0; n < ttq.methods.length; n++) ttq.setAndDefer(e, ttq.methods[n]); return e; };
    ttq.load = function (e, n) {
      var r = "https://analytics.tiktok.com/i18n/pixel/events.js"; ttq._i = ttq._i || {}; ttq._i[e] = []; ttq._i[e]._u = r;
      ttq._t = ttq._t || {}; ttq._t[e] = +new Date; ttq._o = ttq._o || {}; ttq._o[e] = n || {};
      var o = d.createElement("script"); o.type = "text/javascript"; o.async = !0; o.src = r + "?sdkid=" + e + "&lib=" + t;
      var a = d.getElementsByTagName("script")[0]; a.parentNode.insertBefore(o, a);
    };
    ttq.load(id);
  }(window, document, "ttq");
  /* eslint-enable */
}

// Carga los pixeles (una sola vez). `conVisita`: además cuenta la visita a la página (solo en la página web).
export function cargarAnuncios({ conVisita = true } = {}) {
  if (typeof window === "undefined" || !anunciosActivos()) return;
  if (!cargados) {
    cargados = true;
    try { if (META_ID) cargarMeta(META_ID); } catch { /* sin pixel de Meta */ }
    try { if (TIKTOK_ID) cargarTikTok(TIKTOK_ID); } catch { /* sin pixel de TikTok */ }
  }
  if (conVisita) {
    try { window.fbq?.("track", "PageView"); } catch { /* nada */ }
    try { window.ttq?.page?.(); } catch { /* nada */ }
  }
}

// Nombres de cada evento en Meta y en TikTok (los estándar, para que ambos los entiendan sin configurar nada).
const EVENTOS = {
  inicio: { meta: "Lead", tiktok: "ClickButton" }, // tocó el botón de pagar en la página de anuncios
  video: { meta: "ViewContent", tiktok: "ViewContent" }, // activó el sonido del video
  registro: { meta: "CompleteRegistration", tiktok: "CompleteRegistration" },
  prueba: { meta: "StartTrial", tiktok: "Subscribe" },
  compra: { meta: "Purchase", tiktok: "CompletePayment" },
};

// Manda un evento. `datos`: { valor, moneda, plan }. Devuelve una promesa que termina en máx. ~800 ms,
// para poder esperarla antes de cambiar de página sin que la persona note la espera.
export function registrarEvento(nombre, { valor, moneda = "USD", plan } = {}) {
  const ev = EVENTOS[nombre];
  if (typeof window === "undefined" || !ev || !anunciosActivos()) return Promise.resolve();
  cargarAnuncios({ conVisita: false });
  const extra = {};
  const monto = Number(valor);
  if (Number.isFinite(monto)) { extra.value = monto; extra.currency = moneda || "USD"; }
  if (plan) extra.content_name = plan;
  try { window.fbq?.("track", ev.meta, extra); } catch { /* nada */ }
  try { window.ttq?.track?.(ev.tiktok, { ...extra, ...(plan ? { content_id: plan, content_type: "product" } : {}) }); } catch { /* nada */ }
  return new Promise((r) => setTimeout(r, 800));
}
