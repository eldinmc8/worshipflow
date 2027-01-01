// Ventana "Tu plan": plan actual, uso (miembros / canciones / ministerios) y los 3 planes para elegir.
// "Pagar con tarjeta" (2026-11-13) lleva a worshipflowapp.com/web/pagar (Paddle) — solo administradores de la
// iglesia, y mientras se prueba con el sandbox solo el super admin. Si la iglesia ya tiene una suscripción viva, no
// se abre otro pago (crearía una segunda): "Cambiar a este plan" la modifica en Paddle con prorrateo (Edge Function
// paddle-suscripcion) y "Administrar mi suscripción" abre el portal de Paddle (tarjeta, recibos, cancelar).
// "Quiero este plan" (WhatsApp) sigue para pagos por transferencia: el super admin activa el plan desde la consola.
import { tomarPagoTrasCrear } from "../lib/pagoTrasCrear.js";
import { useEffect, useState } from "react";
import { Crown, Check } from "lucide-react";
import { ModalShell } from "../pantallas/compartido.jsx";
import { planesParaElegir, versionDe, PLANES_LANZAMIENTO, planActual, planPorId, usePlan, recargarPlan, diasRestantes, onAbrirPlanes } from "../lib/planes.js";
import { WHATSAPP_SOPORTE } from "../lib/soporte.js";
import { supabase, callUsersFunction } from "../lib/supabaseClient.js";
import { confirmDialog } from "../lib/confirm.js";
import { showToast } from "../lib/toast.js";
import { pagosConfigurados, PAGOS_SOLO_SUPER_ADMIN, enlacePago, pagoConTarjetaListo } from "../lib/paddle.js";
import { TarjetaBeneficio } from "./BeneficioPlan.jsx";

function Medidor({ label, usados, limite }) {
  const pct = limite == null ? 0 : Math.min(100, Math.round((usados / Math.max(limite, 1)) * 100));
  const lleno = limite != null && usados >= limite;
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
        <span style={{ color: "var(--wf-text-2)" }}>{label}</span>
        <span style={{ fontWeight: 700, color: lleno ? "#C23B32" : "var(--wf-text)" }}>{usados}{limite == null ? " · ilimitado" : ` de ${limite}`}</span>
      </div>
      {limite != null && (
        <div style={{ height: 6, borderRadius: 6, background: "var(--wf-hover)", overflow: "hidden" }}>
          <div style={{ width: `${pct}%`, height: "100%", borderRadius: 6, background: lleno ? "#C23B32" : "var(--wf-brand-accent)" }} />
        </div>
      )}
    </div>
  );
}

export function PlanesModal({ onClose, teamName }) {
  const plan = usePlan();
  const [anual, setAnual] = useState(false);
  useEffect(() => { recargarPlan(); }, []);
  const [correo, setCorreo] = useState("");
  const [superAdmin, setSuperAdmin] = useState(false);
  useEffect(() => {
    supabase.auth.getUser?.().then(({ data }) => setCorreo(data?.user?.email || "")).catch(() => {});
    if (PAGOS_SOLO_SUPER_ADMIN) supabase.rpc?.("soy_super_admin").then(({ data }) => setSuperAdmin(!!data)).catch(() => {});
  }, []);
  // Pago atrasado (2026-12-22): Paddle sigue reintentando esa suscripción, aunque la iglesia ya esté en Gratis. Se
  // arregla en el portal; abrir otro pago crearía una segunda suscripción.
  const pagoAtrasado = plan?.pago_estado === "past_due" && !!plan?.soy_admin;
  const puedePagar = !pagoAtrasado && pagosConfigurados() && !!plan?.soy_admin && !!plan?.iglesia_id && !plan?.tiene_suscripcion && (!PAGOS_SOLO_SUPER_ADMIN || superAdmin);
  // Ya no se ofrece el mes gratis con tarjeta (Eldin, 2026-12-07): las iglesias nuevas reciben 14 días del plan
  // Iglesia sin tarjeta al crearse. El beneficio de lanzamiento por grupo sigue en TarjetaBeneficio.
  // Iglesia que ya paga con tarjeta: cambia de plan o administra su suscripción sin escribir por WhatsApp.
  const conSuscripcion = !!plan?.tiene_suscripcion && !!plan?.soy_admin && !pagoAtrasado;
  const [ocupado, setOcupado] = useState(false);
  const periodoSel = anual ? "anual" : "mensual";
  const cambiarPlan = async (p) => {
    if (ocupado) return;
    setOcupado(true);
    try {
      const vista = await callUsersFunction("paddle-suscripcion", { accion: "previsualizar", plan: p.id, periodo: periodoSel });
      const monto = `$${Number(vista.monto || 0).toFixed(2)} ${vista.moneda || "USD"}`;
      const detalle = vista.accion === "credit"
        ? `Te queda a favor ${monto}, que se descuenta de tus próximos cobros.`
        : vista.monto > 0 ? `Hoy se cobra ${monto} por los días que quedan de tu periodo.` : "Hoy no se cobra nada extra.";
      const precio = anual ? `$${p.precioAnual} al año` : `$${p.precio} al mes`;
      if (!(await confirmDialog(`¿Cambiar al plan ${p.nombre} (${precio})? ${detalle}`, { textoConfirmar: "Cambiar plan" }))) return;
      await callUsersFunction("paddle-suscripcion", { accion: "cambiar", plan: p.id, periodo: periodoSel });
      showToast(`Listo. Tu iglesia pasa al plan ${p.nombre} en unos segundos.`, "info");
      // El plan lo cambia el aviso de Paddle; se vuelve a leer unas veces mientras llega.
      for (let i = 0; i < 6; i++) {
        await new Promise((r) => setTimeout(r, 2500));
        const nuevo = await recargarPlan();
        if (nuevo?.plan === p.id && nuevo?.periodo === periodoSel) break;
      }
    } catch (e) {
      showToast(e.message || "No se pudo cambiar el plan.", "error");
    } finally {
      setOcupado(false);
    }
  };
  const abrirPortal = async () => {
    if (ocupado) return;
    setOcupado(true);
    try {
      const { url } = await callUsersFunction("paddle-suscripcion", { accion: "portal" });
      if (url) window.open(url, "_blank", "noopener");
      else showToast("No se pudo abrir el portal de Paddle.", "error");
    } catch (e) {
      showToast(e.message || "No se pudo abrir el portal de Paddle.", "error");
    } finally {
      setOcupado(false);
    }
  };
  const actual = planActual(plan);
  // Precios 2027 (Eldin, 2026-12-30): la iglesia que ya paga ve los planes y precios de su versión; las demás (Gratis,
  // prueba, sin plan) eligen entre los precios nuevos, sin plan Gratis. El enlace de pago lleva la versión de la lista.
  const planes = planesParaElegir(plan);
  const versionPrecios = versionDe(planes);
  const dias = diasRestantes(plan?.vence);
  const enPrueba = !!plan?.en_prueba;

  const pedir = (p) => {
    const texto = `Hola, quiero el plan ${p.nombre} de WorshipFlow (${anual ? `$${p.precioAnual} al año` : `$${p.precio} al mes`}) para ${teamName || "mi iglesia"}.`;
    window.open(`https://wa.me/${WHATSAPP_SOPORTE}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
  };

  return (
    <ModalShell title="Tu plan" icon={Crown} color="var(--wf-brand-accent)" onClose={onClose} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <TarjetaBeneficio plan={plan} correo={correo} puedeActivar={puedePagar} teamName={teamName} />
        {pagoAtrasado && (
          <div role="alert" style={{ background: "var(--wf-bg)", boxShadow: "0 0 0 2px #C23B32", borderRadius: 14, padding: 14, marginBottom: 14 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#C23B32", marginBottom: 4 }}>Tu último pago no pasó</div>
            <div style={{ fontSize: 12.5, marginBottom: 10 }}>
              {plan.vencido
                ? `Tu iglesia ${plan.sin_plan ? "quedó sin plan" : "pasó a Gratis"} y todo sigue guardado. Arregla el pago y tu plan vuelve solo.`
                : `Tu iglesia conserva su plan hasta el ${new Date(plan.vence).toLocaleDateString()}. Si el pago no se arregla, pierde el plan sin borrar nada.`}
            </div>
            <button onClick={abrirPortal} disabled={ocupado} style={{ width: "100%", border: "none", borderRadius: 12, padding: "10px 12px", fontSize: 13, fontWeight: 700, cursor: ocupado ? "wait" : "pointer", background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", opacity: ocupado ? 0.6 : 1 }}>
              Arreglar mi pago
            </button>
          </div>
        )}
        {plan && (
          <div style={{ background: "var(--wf-bg)", borderRadius: 14, padding: 14, marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <span style={{ fontSize: 16, fontWeight: 700 }}>{actual.nombre === "Sin plan" ? "Sin plan" : `Plan ${actual.nombre}`}</span>
              {enPrueba && <span style={{ fontSize: 11, fontWeight: 700, background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", borderRadius: 12, padding: "3px 9px" }}>Prueba: {dias} {dias === 1 ? "día" : "días"}</span>}
              {!enPrueba && plan.vence && !plan.vencido && <span style={{ fontSize: 11, color: "var(--wf-muted)" }}>Hasta {new Date(plan.vence).toLocaleDateString()}</span>}
            </div>
            {plan.prueba_terminada && (
              <div style={{ fontSize: 12, color: "var(--wf-text-2)", marginBottom: 10 }}>{plan.sin_plan ? "Terminó tu prueba gratis del plan Iglesia. Todo sigue guardado; elige un plan para volver a transmitir tus cultos." : "Terminó tu prueba gratis del plan Iglesia. Estás en Gratis y todo sigue guardado; elige un plan para volver a usarlo todo."}</div>
            )}
            {plan.sin_plan && !plan.prueba_terminada && !pagoAtrasado && (
              <div style={{ fontSize: 12, color: "var(--wf-text-2)", marginBottom: 10 }}>Tu iglesia todavía no tiene plan. Puedes preparar tus cultos y probarlos con 2 transmisiones en modo práctica; para seguir transmitiendo, elige un plan. Todo lo que guardes se queda.</div>
            )}
            {plan.gratis_hasta && !plan.tiene_suscripcion && (
              <div style={{ fontSize: 12, color: "var(--wf-text-2)", marginBottom: 10 }}>El plan Gratis termina el {fechaLarga(plan.gratis_hasta)}. Después, para transmitir tus cultos necesitarás un plan de pago. Tus datos se quedan guardados.</div>
            )}
            {plan.vencido && !pagoAtrasado && !plan.prueba_terminada && plan.plan_contratado !== "gratis" && (
              <div style={{ fontSize: 12, color: "#C23B32", marginBottom: 10 }}>Tu plan {planPorId(plan.plan_contratado).nombre} venció. Tus datos siguen guardados; renueva para volver a usar todo.</div>
            )}
            <Medidor label="Miembros" usados={plan.uso?.miembros ?? 0} limite={plan.limites?.miembros} />
            <Medidor label="Canciones" usados={plan.uso?.canciones ?? 0} limite={plan.limites?.canciones} />
            <Medidor label={Number(plan.version) >= 2 ? "Grupos" : "Ministerios"} usados={plan.uso?.ministerios ?? 0} limite={plan.limites?.ministerios} />
            {plan.dias_en_vivo?.limite != null && <Medidor label="Días en vivo este mes" usados={plan.dias_en_vivo.usados ?? 0} limite={plan.dias_en_vivo.limite} />}
          </div>
        )}

        <div style={{ display: "flex", background: "var(--wf-hover)", borderRadius: 14, padding: 3, marginBottom: 12 }}>
          {[false, true].map((a) => (
            <button key={String(a)} onClick={() => setAnual(a)} style={{ flex: 1, border: "none", borderRadius: 12, padding: "7px 6px", fontSize: 12, fontWeight: 700, cursor: "pointer", background: anual === a ? "var(--wf-card)" : "transparent", color: "var(--wf-text)", boxShadow: anual === a ? "0 2px 8px rgba(22,50,79,0.12)" : "none" }}>
              {a ? "Anual · 2 meses gratis" : "Mensual"}
            </button>
          ))}
        </div>

        {planes === PLANES_LANZAMIENTO && (
          <div style={{ fontSize: 12.5, color: "var(--wf-text-2)", background: "var(--wf-bg)", borderRadius: 12, padding: "10px 12px", marginBottom: 10 }}>
            <b>Precio de lanzamiento hasta el 31 de marzo.</b> Si eliges tu plan antes, te quedas con este precio mientras mantengas tu plan. Después serán $17.99, $39.99 y $63.99 al mes.
          </div>
        )}
        {planes.map((p) => {
          // Con suscripción, el mismo plan en otro periodo (mensual ↔ anual) también se puede cambiar.
          const esActual = p.id === actual.id && !enPrueba && (!conSuscripcion || plan?.periodo === periodoSel);
          const conTarjeta = puedePagar && pagoConTarjetaListo(p.id, versionPrecios);
          return (
            <div key={p.id} style={{ background: "var(--wf-card)", boxShadow: esActual ? `0 0 0 2px ${p.color}` : "0 3px 14px rgba(22,50,79,0.09)", borderRadius: 16, padding: 14, marginBottom: 10 }}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: p.color }}>
                  {p.nombre}
                  {p.destacado && <span style={{ marginLeft: 8, fontSize: 10.5, fontWeight: 700, background: p.color, color: "#fff", borderRadius: 10, padding: "2px 8px", verticalAlign: "middle" }}>{p.destacado}</span>}
                </span>
                <span style={{ fontSize: 18, fontWeight: 700 }}>
                  {p.precio === 0 ? "$0" : anual ? `$${p.precioAnual}` : `$${p.precio}`}
                  <span style={{ fontSize: 11, fontWeight: 500, color: "var(--wf-muted)" }}>{p.precio === 0 ? "" : anual ? " /año" : " /mes"}</span>
                </span>
              </div>
              <div style={{ fontSize: 12, color: "var(--wf-muted)", marginBottom: 8 }}>{p.resumen}</div>
              {p.incluye.map((t) => (
                <div key={t} style={{ display: "flex", gap: 6, alignItems: "flex-start", fontSize: 12.5, marginBottom: 3 }}>
                  <Check size={14} color={p.color} style={{ flexShrink: 0, marginTop: 2 }} /> {t}
                </div>
              ))}
              {esActual ? (
                <div style={{ marginTop: 10, fontSize: 12, fontWeight: 700, color: p.color, textAlign: "center" }}>Tu plan actual</div>
              ) : p.precio > 0 && conSuscripcion ? (
                <button onClick={() => cambiarPlan(p)} disabled={ocupado} style={{ marginTop: 10, width: "100%", border: "none", borderRadius: 12, padding: "9px 10px", fontSize: 13, fontWeight: 700, cursor: ocupado ? "wait" : "pointer", background: p.color, color: "#fff", opacity: ocupado ? 0.6 : 1 }}>
                  {p.id === actual.id ? `Cambiar a pago ${periodoSel}` : "Cambiar a este plan"}
                </button>
              ) : p.precio > 0 ? (
                <>
                  {conTarjeta && (
                    <a href={enlacePago({ plan: p.id, anual, iglesiaId: plan.iglesia_id, correo, version: versionPrecios })} style={{ display: "block", textAlign: "center", textDecoration: "none", marginTop: 10, width: "100%", boxSizing: "border-box", borderRadius: 12, padding: "9px 10px", fontSize: 13, fontWeight: 700, background: p.color, color: "#fff" }}>
                      Pagar con tarjeta
                    </a>
                  )}
                  <button onClick={() => pedir(p)} style={{ marginTop: conTarjeta ? 6 : 10, width: "100%", border: "none", borderRadius: 12, padding: "9px 10px", fontSize: 13, fontWeight: 700, cursor: "pointer", background: conTarjeta ? "transparent" : p.color, color: conTarjeta ? p.color : "#fff" }}>
                    {conTarjeta ? "Prefiero pagar por transferencia" : "Quiero este plan"}
                  </button>
                </>
              ) : null}
            </div>
          );
        })}
        {conSuscripcion && (
          <div style={{ textAlign: "center", margin: "4px 0 10px" }}>
            <button onClick={abrirPortal} disabled={ocupado} style={{ border: "1px solid var(--wf-border)", background: "var(--wf-card)", color: "var(--wf-text)", borderRadius: 12, padding: "9px 14px", fontSize: 13, fontWeight: 700, cursor: ocupado ? "wait" : "pointer" }}>
              Administrar mi suscripción
            </button>
            <div style={{ fontSize: 11.5, color: "var(--wf-muted)", marginTop: 6 }}>Cambia tu tarjeta, descarga tus recibos o cancela. Al cambiar de plan solo se cobra la diferencia.</div>
          </div>
        )}
        {plan?.tiene_suscripcion && !plan?.soy_admin && (
          <div style={{ fontSize: 12, color: "var(--wf-muted)", textAlign: "center", margin: "4px 0 8px" }}>
            Tu iglesia paga con tarjeta. Solo un administrador puede cambiar el plan.
          </div>
        )}
        <div style={{ fontSize: 11, color: "var(--wf-faint)", textAlign: "center", margin: "4px 0 8px" }}>
          Bajar de plan nunca borra nada: lo que pase del límite queda guardado, solo no se puede agregar más.
        </div>
      </div>
    </ModalShell>
  );
}

// "31 de marzo" (el último día del Gratis, hora de Guatemala; la fecha guardada es el instante en que termina).
function fechaLarga(iso) {
  return new Date(new Date(iso).getTime() - 1).toLocaleDateString("es", { day: "numeric", month: "long", timeZone: "America/Guatemala" });
}

export const CLAVE_PLANES_WEB = "wf-abrir-planes";

// Montado una vez (main.jsx): abre la ventana cuando cualquier candado llama abrirPlanes().
export default function PlanesHost() {
  const [abierto, setAbierto] = useState(false);
  useEffect(() => onAbrirPlanes(() => setAbierto(true)), []);
  // "Elegir plan" en la página web (2026-11-18) llega aquí con ?planes=1. Se guarda el pedido (sobrevive al inicio
  // de sesión, incluso con Google) y se abre la ventana en cuanto se sepa que quien entró es administrador.
  const plan = usePlan();
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (!url.searchParams.has("planes")) return;
      sessionStorage.setItem(CLAVE_PLANES_WEB, "1");
      url.searchParams.delete("planes");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch { /* sin almacenamiento: no pasa nada */ }
  }, []);
  useEffect(() => {
    if (!plan) return;
    try {
      // También quien llegó desde la página de anuncios y acaba de crear su iglesia (lib/pagoTrasCrear.js).
      const delAnuncio = tomarPagoTrasCrear();
      if (!sessionStorage.getItem(CLAVE_PLANES_WEB) && !delAnuncio) return;
      sessionStorage.removeItem(CLAVE_PLANES_WEB);
    } catch { return; }
    if (plan.soy_admin) setAbierto(true);
    else showToast("Solo el administrador de tu iglesia puede elegir el plan.");
  }, [plan]);
  return abierto ? <PlanesModal onClose={() => setAbierto(false)} /> : null;
}
