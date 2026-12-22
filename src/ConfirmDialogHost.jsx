import { useEffect, useRef, useState } from "react";
import { subscribeConfirm, resolverConfirm } from "./lib/confirm.js";

import { useCerrarConAtras } from "./lib/atras.js";
import { useAspectoNuevo } from "./lib/aspecto.js";
import { VENTANA_SE_VA, useSalidaSuave } from "./lib/movimiento.js";
// Se monta UNA sola vez en main.jsx (igual que ToastHost) para que funcione desde cualquier
// pantalla. Reemplaza window.confirm()/window.prompt() nativos por una tarjeta con la identidad
// visual de la app — el diálogo del navegador delataba que esto corre en
// worshipflow-pearl.vercel.app en vez de sentirse como una app real, y no hay forma de ocultar eso
// sin dominio propio.
export default function ConfirmDialogHost() {
  const [dialog, setDialog] = useState(null); // { tipo, mensaje, titulo, textoConfirmar, danger, placeholder } | null
  const [valor, setValor] = useState("");
  const inputRef = useRef(null);
  const nuevo = useAspectoNuevo();

  useEffect(() => subscribeConfirm((d) => { setDialog(d); setValor(d.valorInicial ?? ""); }), []);
  // Foco automático en el campo de texto apenas aparece un diálogo tipo "prompt" — igual que hacía
  // window.prompt() nativo, sin que la persona tenga que tocar el campo primero.
  useEffect(() => {
    if (dialog?.tipo === "prompt") inputRef.current?.focus();
  }, [dialog]);

  // Atrás del teléfono = Cancelar (ver lib/atras.js).
  useCerrarConAtras(!!dialog, () => { resolverConfirm(dialog?.tipo === "prompt" ? null : false); setDialog(null); });
  if (!dialog) return null;
  const esPrompt = dialog.tipo === "prompt";

  const cerrar = (valorFinal) => {
    resolverConfirm(valorFinal);
    setDialog(null);
  };
  const aceptar = () => cerrar(esPrompt ? (valor.trim() || null) : true);
  const cancelar = () => cerrar(esPrompt ? null : false);

  if (nuevo) return <DialogoNuevo dialog={dialog} esPrompt={esPrompt} valor={valor} setValor={setValor} inputRef={inputRef} aceptar={aceptar} cancelar={cancelar} />;
  return (
    <div
      data-dialogo-confirmacion
      style={{ position: "fixed", inset: 0, background: "rgba(8,10,14,0.65)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 20000, padding: 20 }}
      onClick={cancelar}
    >
      <div
        className="screen-enter"
        style={{ width: 340, maxWidth: "100%", background: "var(--wf-card)", borderRadius: 20, boxShadow: "0 20px 50px rgba(0,0,0,0.35)", padding: 24, fontFamily: "var(--wf-font-ui)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {dialog.titulo && (
          <div style={{ fontFamily: "var(--wf-font-titulo)", letterSpacing: "-0.02em", fontSize: 17, fontWeight: 600, color: "var(--wf-heading)", marginBottom: 8 }}>{dialog.titulo}</div>
        )}
        <div style={{ fontSize: 14, color: "var(--wf-text)", lineHeight: 1.5, marginBottom: esPrompt ? 12 : 22 }}>{dialog.mensaje}</div>
        {esPrompt && (
          <input
            ref={inputRef}
            type={dialog.esPassword ? "password" : "text"}
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") aceptar(); }}
            placeholder={dialog.placeholder || ""}
            style={{ width: "100%", background: "var(--wf-bg)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "10px 12px", fontSize: 14, color: "var(--wf-text)", outline: "none", boxSizing: "border-box", marginBottom: 22 }}
          />
        )}
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button
            onClick={cancelar}
            style={{ background: "var(--wf-hover)", border: "none", borderRadius: 12, padding: "9px 16px", fontSize: 13, fontWeight: 700, color: "var(--wf-text)", cursor: "pointer" }}
          >
            Cancelar
          </button>
          <button
            onClick={aceptar}
            style={{ background: dialog.danger ? "#C23B32" : "var(--wf-brand-accent)", border: "none", borderRadius: 12, padding: "9px 16px", fontSize: 13, fontWeight: 700, color: dialog.danger ? "#fff" : "var(--wf-brand-primary)", cursor: "pointer" }}
          >
            {dialog.textoConfirmar || "Aceptar"}
          </button>
        </div>
      </div>
    </div>
  );
}

// La misma pregunta en el aspecto nuevo: letra y botones grandes, y se despide al cerrar.
function DialogoNuevo({ dialog, esPrompt, valor, setValor, inputRef, aceptar, cancelar }) {
  const velo = useRef(null);
  useSalidaSuave(velo, VENTANA_SE_VA);
  return (
    <div ref={velo} data-dialogo-confirmacion className="wf-velo" onClick={cancelar}
      style={{ position: "fixed", inset: 0, background: "rgba(10,20,32,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 20000, padding: 20 }}>
      <div role="alertdialog" aria-modal="true" aria-label={dialog.titulo || dialog.mensaje} className="wf-ventana" onClick={(e) => e.stopPropagation()}
        style={{ width: 380, maxWidth: "100%", boxSizing: "border-box", background: "var(--wf-card)", borderRadius: 28, boxShadow: "0 30px 70px -20px rgba(10,20,32,.55)", padding: 22, fontFamily: "var(--wf-font-ui)" }}>
        {dialog.titulo && <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.022em", lineHeight: 1.2, color: "var(--wf-heading)", marginBottom: 8 }}>{dialog.titulo}</div>}
        <div style={{ fontSize: 16, color: "var(--wf-text)", lineHeight: 1.5, marginBottom: esPrompt ? 14 : 22 }}>{dialog.mensaje}</div>
        {esPrompt && (
          <input ref={inputRef} type={dialog.esPassword ? "password" : "text"} value={valor} onChange={(e) => setValor(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") aceptar(); }} placeholder={dialog.placeholder || ""}
            style={{ width: "100%", background: "var(--wf-bg)", border: "1px solid var(--wf-border)", borderRadius: 16, padding: "14px 15px", fontSize: 16, color: "var(--wf-text)", outline: "none", boxSizing: "border-box", marginBottom: 20, fontFamily: "inherit" }} />
        )}
        <div style={{ display: "flex", gap: 10 }}>
          {[["Cancelar", cancelar, { background: "var(--wf-hover)", color: "var(--wf-text)" }],
            [dialog.textoConfirmar || "Aceptar", aceptar, dialog.danger ? { background: "#C23B32", color: "#fff" } : { background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)" }]].map(([texto, hacer, color], i) => (
            <button key={i} type="button" onClick={hacer} style={{ flex: i ? 1.3 : 1, minHeight: 52, padding: "8px 14px", border: "none", borderRadius: 18, fontSize: 16, fontWeight: 700, lineHeight: 1.2, cursor: "pointer", fontFamily: "inherit", ...color }}>{texto}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
