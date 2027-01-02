// Va primero: en navegadores viejos pone un ResizeObserver de respaldo antes de que cargue lo demás.
import './lib/resizeObserverRespaldo.js'
import { StrictMode, Suspense, lazy, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './aspecto.css'
import './lib/pwaInstall.js'
import { iniciarActualizacionAutomatica, aplicarActualizacion, pausarActualizacion } from './lib/swUpdate.js'
import { iniciarTema } from './lib/theme.js'
import { iniciarPreferencias } from './lib/preferencias.js'
import { iniciarAspecto } from './lib/aspecto.js'
import { aperturaMontada } from './lib/apertura.js'
// Página web liviana (2026-12-29, pauta de enero): cada pantalla se baja solo cuando se usa. Antes quien abría
// worshipflowapp.com descargaba la app entera (~550 KB comprimidos) solo para ver la página. SitioWeb queda aquí
// directo porque es lo primero que ven las iglesias que llegan por los anuncios.
const AuthGate = lazy(() => import('./AuthGate.jsx'))
const PublicScreen = lazy(() => import('./PublicScreen.jsx'))
const PantallaEscenario = lazy(() => import('./PantallaEscenario.jsx'))
const PantallaTransmision = lazy(() => import('./PantallaTransmision.jsx'))
const ConectarTv = lazy(() => import('./ConectarTv.jsx'))
const CrearIglesia = lazy(() => import('./CrearIglesia.jsx'))
const ConsentimientoOAuth = lazy(() => import('./ConsentimientoOAuth.jsx'))
const PlanesHost = lazy(() => import('./components/PlanesModal.jsx'))
import Cargando from './components/Cargando.jsx'
import { recordarPagoTrasCrear } from './lib/pagoTrasCrear.js'
import { guardarOrigenDeLaDireccion } from './lib/origenVisita.js'
import { esPantallaDePermiso } from './lib/consentimientoOAuth.js'
import { leerPantallaDeUrl, leerEscenarioDeUrl, leerTransmisionDeUrl } from './lib/enlacePantalla.js'
import SitioWeb, { esRutaSitioWeb } from './SitioWeb.jsx'
import { mostrarPortada } from './lib/portada.js'
import { manifestDePantalla } from './lib/manifestPantalla.js'
import { esFuenteDeTransmision } from './lib/pantallaCompleta.js'
import ToastHost from './ToastHost.jsx'
import ConfirmDialogHost from './ConfirmDialogHost.jsx'
import ErrorPantalla from './ErrorPantalla.jsx'
import { iniciarMonitoreo } from './lib/monitoreo.js'

iniciarMonitoreo()

// La pantalla pública vive en su propia URL (?screen=publico) para poder instalarse
// como PWA independiente del panel de control del operador (útil para un dispositivo fijo junto
// al proyector que arranca directo en la pantalla en vivo). El panel de control (esta misma app,
// sin ese parámetro) usa el manifest principal — cada uno con su propio manifest.webmanifest para
// que "Instalar app" abra la pantalla correcta según desde dónde se instaló.
// También el enlace corto /p/<iglesia> (ver lib/enlacePantalla.js) para abrirla en otro equipo.
const isPublicScreen = !!leerPantallaDeUrl(window.location.pathname, window.location.search)
// Pantalla de escenario (stage display) para quienes están en la plataforma: /e/<iglesia>.
const isEscenario = !isPublicScreen && !!leerEscenarioDeUrl(window.location.pathname, window.location.search)
// Salida para la transmisión (OBS): /t/<iglesia> — fondo transparente, solo la letra en una franja.
const isTransmision = !isPublicScreen && !isEscenario && !!leerTransmisionDeUrl(window.location.pathname, window.location.search)
// Conectar TV con un número de 6 dígitos (Smart TV): /tv
const isConectarTv = /^\/tv\/?$/.test(window.location.pathname)
// Alta de una iglesia nueva (Fase 4) — su propia URL (?crear-iglesia), sin ningún enlace visible
// hacia ella desde el resto de la app (ver CrearIglesia.jsx para el porqué).
const isCrearIglesia = new URLSearchParams(window.location.search).has('crear-iglesia')
// Pantalla de permiso del conector de Claude (2027-01-01, ver ConsentimientoOAuth.jsx): /oauth/consent?authorization_id=...
const isPermisoApp = esPantallaDePermiso(window.location)
// Desde la página de anuncios (?crear-iglesia&planes=1): se recuerda 2 h, para abrir el pago al crear la iglesia
// (también si confirma el correo en otra pestaña o entra con Google).
if (isCrearIglesia && new URLSearchParams(window.location.search).has('planes')) recordarPagoTrasCrear()
// De dónde llegó la visita (enlaces marcados con utm_source, o clic de un anuncio): ver lib/origenVisita.js.
guardarOrigenDeLaDireccion()
// Página web pública (inicio, precios, términos, privacidad, reembolsos): /web/... — ver SitioWeb.jsx.
// En worshipflowapp.com, "/" siempre muestra la página web; la app vive en app.worshipflowapp.com (ver lib/portada.js).
const isSitioWeb = !isPermisoApp && (esRutaSitioWeb(window.location.pathname) || mostrarPortada({
  hostname: window.location.hostname, pathname: window.location.pathname, search: window.location.search,
  hash: window.location.hash,
}))
if (isTransmision) {
  // Vive dentro de OBS: cada versión nueva entra sola (no hay pantalla completa que perder).
  pausarActualizacion(false)
} else if (isPublicScreen || isEscenario || isConectarTv) {
  // Una pantalla de proyección/escenario nunca se recarga sola por una versión nueva (perdería la
  // pantalla completa en pleno culto): la toma la próxima vez que se abra. Ver pausarActualizacion.
  // EXCEPTO dentro de OBS u otro programa de transmisión (2026-11-15): ahí no hay pantalla completa
  // que perder y la fuente "Navegador" nunca se cierra, así que con la pausa se quedaba para siempre con
  // la versión vieja (seguía saliendo "Toca para pantalla completa" ya publicado el arreglo). Ahí cada
  // versión nueva entra sola: la fuente se recarga en un instante y sigue mostrando lo que está al aire.
  pausarActualizacion(!esFuenteDeTransmision())
  const link = document.querySelector('link[rel="manifest"]')
  // Manifest armado aquí mismo (2026-11-02) para que "Agregar a inicio" / "Instalar" abra EXACTAMENTE
  // esta pantalla de esta iglesia (/p/<iglesia> o /e/<iglesia>). Con el archivo fijo, el ícono siempre
  // abría la proyección de la iglesia por defecto, aunque se hubiera agregado desde la de escenario.
  if (link) link.setAttribute('href', manifestDePantalla(isEscenario ? 'escenario' : 'proyeccion'))
} else if (!isSitioWeb) {
  // Antes de que React monte nada — así no hay parpadeo de claro-y-luego-oscuro si ya se había
  // elegido oscuro antes. La pantalla de Proyección real nunca aplica esto: siempre se ve oscura.
  iniciarTema()
  // Tamaño de letra de este dispositivo (Ajustes → Apariencia). Nunca en la Proyección.
  iniciarPreferencias()
  // Aspecto nuevo (2026-12-22): prendido para todos, salvo donde se eligió el anterior.
  iniciarAspecto()
}

// Aviso de actualización VISIBLE apenas se detecta una versión nueva — antes esto solo vivía como un
// botón dentro de Ajustes ("Buscar actualizaciones"), que sirve para quien ya sabe que existe, pero no
// para quien nunca entra ahí o casi no abre la app: a esa gente había que plantarle el aviso enfrente,
// sin que tenga que ir a buscarlo. Este componente envuelve TODO (login incluido, no solo la app ya
// adentro) para que se vea sin importar en qué pantalla esté la persona cuando se detecta la
// actualización.
function App() {
  const [updateReady, setUpdateReady] = useState(false)
  useEffect(() => {
    iniciarActualizacionAutomatica(() => setUpdateReady(true))
    aperturaMontada() // ya hay algo puesto: la entrada del aspecto nuevo puede subir
  }, [])

  return (
    <>
      {updateReady && !isTransmision && (
        <div style={{ position: 'fixed', left: 0, right: 0, top: 0, zIndex: 10000, background: 'var(--wf-brand-primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 10, padding: '10px 16px', fontFamily: "'Poppins', sans-serif", fontSize: 13, fontWeight: 600, boxShadow: '0 4px 14px rgba(0,0,0,0.25)' }}>
          <span>Hay una nueva actualización disponible</span>
          <button
            onClick={() => aplicarActualizacion()}
            style={{ background: 'var(--wf-brand-accent)', color: '#16233A', border: 'none', borderRadius: 20, padding: '6px 16px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
          >
            Actualizar
          </button>
        </div>
      )}
      {/* Proyección, escenario y OBS esperan sin nada en pantalla; la app y el alta, con el "Cargando" de siempre. */}
      <ErrorPantalla>
        <Suspense fallback={isPublicScreen || isEscenario || isTransmision ? null : <Cargando />}>
          {isPublicScreen ? <PublicScreen /> : isEscenario ? <PantallaEscenario /> : isTransmision ? <PantallaTransmision /> : isConectarTv ? <ConectarTv /> : isPermisoApp ? <ConsentimientoOAuth /> : isCrearIglesia ? <CrearIglesia /> : isSitioWeb ? <SitioWeb /> : <AuthGate />}
        </Suspense>
      </ErrorPantalla>
      <ToastHost />
      <ConfirmDialogHost />
      {!isPublicScreen && !isEscenario && !isTransmision && !isConectarTv && !isCrearIglesia && !isSitioWeb && <Suspense fallback={null}><PlanesHost /></Suspense>}
    </>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
