import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import legacy from '@vitejs/plugin-legacy'
import { VitePWA } from 'vite-plugin-pwa'
import versionCelular from './src/versionCelular.json'
import { TITULO_SITIO, etiquetasHead, resumenParaRobots } from './src/lib/sitioWebDatos.js'

// Publica /version-celular.json junto a la app (no se precachea: el service worker solo guarda
// js/css/html). La app ya instalada lo pide al servidor cuando detecta una versión nueva, para saber
// si ese cambio le importa al celular — ver avisarEnEsteDispositivo en src/lib/swUpdate.js.
const publicarVersionCelular = {
  name: 'publicar-version-celular',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version-celular.json', source: JSON.stringify({ version: versionCelular.version }) })
  },
}

// Página web para Google y las IAs (2026-11-24): escribe en el HTML el título, la descripción, la vista previa al
// compartir, los datos JSON-LD y un resumen de la página, todo sacado de src/lib/sitioWebDatos.js (planes y
// preguntas reales). En la app y en las pantallas, un script de index.html borra el resumen antes de pintarlo.
const paginaParaRobots = {
  name: 'pagina-para-robots',
  transformIndexHtml(html) {
    return html
      .replace('<title>WorshipFlow</title>', `<title>${TITULO_SITIO}</title>\n    ${etiquetasHead()}`)
      .replace('<div id="root"></div>', `<div id="root">${resumenParaRobots()}</div>`)
  },
}

// https://vite.dev/config/
// Versión que se ve en el monitoreo de errores (Sentry): el commit que Vercel está publicando.
process.env.VITE_VERSION_APP ||= (process.env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 7)

export default defineConfig({
  plugins: [
    react(),
    // Navegadores viejos de Smart TV (2026-11-13: en un televisor Hisense, worshipflow.../tv quedaba en
    // blanco — su navegador no entiende el JavaScript moderno y no llegaba a pintar nada). Esto publica
    // además una copia de la app traducida para esos navegadores; los modernos siguen bajando la de siempre.
    legacy({ targets: ['chrome >= 49', 'safari >= 10', 'firefox >= 52', 'opera >= 36', 'samsung >= 5', 'ios >= 10'] }),
    publicarVersionCelular,
    paginaParaRobots,
    VitePWA({
      // 'prompt' (no 'autoUpdate'): que una versión nueva se recargue SOLA sin avisar puede pasar en
      // pleno culto a mitad de algo — y para quien nunca abre Ajustes, un cambio publicado tampoco tenía
      // ninguna señal visible de que existía. 'prompt' deja que src/main.jsx muestre un aviso real
      // ("Hay una actualización — Actualizar") apenas se detecta una, y solo se aplica cuando la persona
      // misma toca ese botón — ver swUpdate.js (onNeedRefresh) y el mensaje SKIP_WAITING en sw.js.
      registerType: 'prompt',
      // injectManifest (no generateSW): necesitamos nuestro propio src/sw.js con listeners de
      // "push"/"notificationclick" para las notificaciones reales — generateSW arma el service
      // worker automáticamente y no deja agregarle código propio.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      // pdf.js y mammoth (importar presentaciones, ver src/lib/importarPresentacion.js) pesan ~700 KB y
      // solo se usan al importar desde la computadora: fuera del precache, para que cada celular no los
      // descargue con cada actualización. Se bajan de internet la vez que alguien importa algo.
      injectManifest: {
        globIgnores: ['**/pdf-*.js', '**/pdf.worker*', '**/mammoth*.js', '**/*-legacy-*.js', '**/*-legacy.js'],
        // El archivo principal pasó de 2 MiB (2026-12-16) y Vercel no publicaba: con este límite sigue entrando al precache.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      // El script que este plugin inyecta solo cuando injectRegister queda en su valor por defecto
      // ('auto') es un registro "pelado" -- ni chequea updates activamente ni recarga la página cuando
      // encuentra una versión nueva, solo `navigator.serviceWorker.register(...)` y ya. Por eso, sesión
      // tras sesión, un cambio publicado no se veía hasta cerrar la app del todo y reabrirla: el service
      // worker viejo se quedaba corriendo indefinidamente porque nada le pedía revisar si había uno
      // nuevo. registerType:'autoUpdate' (abajo) solo define QUÉ HACER si se encuentra una versión
      // nueva -- no sirve de nada si nadie pregunta. injectRegister:false apaga ese script pelado; el
      // registro de verdad ahora vive en src/main.jsx, importando virtual:pwa-register a mano, con
      // chequeos activos periódicos (ver ahí el porqué).
      injectRegister: false,
      includeAssets: ['manifest-pantalla.webmanifest'],
      // Manifest principal: el panel de control (Canciones, Eventos, En vivo, Ajustes...). La pantalla
      // de proyección (?screen=publico) usa su propio manifest aparte (public/manifest-pantalla.webmanifest,
      // enlazado dinámicamente desde main.jsx) para poder instalarse como app independiente en un
      // dispositivo fijo junto al proyector que abre directo en la vista en vivo, sin pasar por el login.
      manifest: {
        name: 'WorshipFlow',
        short_name: 'WorshipFlow',
        description: 'Presentación y gestión para tu iglesia',
        lang: 'es',
        start_url: '/',
        // 'standalone' (no 'fullscreen'): en iOS 16.4+ Safari SÍ respeta "fullscreen" del manifest, y ahí
        // esconde la barra de estado por completo pintando esa franja él mismo, fuera del viewport de la
        // página — un negro sólido que ningún CSS nuestro (ni env(safe-area-inset-top)) puede alcanzar,
        // porque no es parte del contenido, es chrome del sistema. "standalone" + el meta
        // apple-mobile-web-app-status-bar-style=black-translucent de abajo es el combo real y bien
        // soportado: la barra de estado queda transparente, nuestro propio header pinta detrás de ella
        // (ver el padding con env(safe-area-inset-top) en PrototipoWorshipFlow.jsx), y así si se puede
        // controlar de verdad. display_override manda primero que "display" en los navegadores que lo
        // soportan (Safari incluido), por eso también hay que reordenarlo aquí y no solo arriba.
        display: 'standalone',
        display_override: ['standalone', 'fullscreen'],
        background_color: '#F4F6FA',
        theme_color: '#16324F',
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
