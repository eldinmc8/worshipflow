import { Copy, Check } from "lucide-react";
import { useState } from "react";
import { showToast } from "../lib/toast.js";
import { useAspectoNuevo } from "../lib/aspecto.js";
import { APPS_IA, DIRECCION_CONECTOR, partesConNegrita, textoQuePuedeHacer } from "../lib/conectarIA.js";

// Ajustes → "Conectar con tu IA" (Eldin, 2027-01-02: una pestaña por app). Cada persona conecta SU cuenta de WorshipFlow
// a su propia IA (Claude, ChatGPT o Gemini) con la misma dirección. Aquí solo van la dirección, copiar y los pasos;
// nada de esto toca la base. Los textos viven en lib/conectarIA.js.
export default function ConectarConClaude({ plan }) {
  const nuevo = useAspectoNuevo();
  const [copiado, setCopiado] = useState(false);
  const [app, setApp] = useState("claude");
  const elegida = APPS_IA.find((a) => a.id === app) || APPS_IA[0];
  const tarjeta = { background: "var(--wf-card)", boxShadow: "var(--wf-sombra)", borderRadius: nuevo ? 22 : 16, padding: nuevo ? 18 : 16, marginBottom: 12 };
  const letra = nuevo ? 15 : 14;

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(DIRECCION_CONECTOR);
      setCopiado(true);
      showToast("Dirección copiada.", "info");
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      window.prompt("Copia esta dirección:", DIRECCION_CONECTOR);
    }
  };

  const que = textoQuePuedeHacer(plan);
  return (
    <>
      <div style={{ fontSize: nuevo ? 15 : 13.5, color: "var(--wf-muted)", margin: "-6px 0 16px", lineHeight: 1.5 }}>
        Conecta tu cuenta de WorshipFlow a tu propia IA y pídele cosas de tus cultos con tus palabras. La IA la usas con tu propia cuenta de esa app.
      </div>

      <div style={tarjeta}>
        <div style={{ fontSize: nuevo ? 15 : 13, fontWeight: 700, color: "var(--wf-text-2)", marginBottom: 8 }}>Dirección del conector</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <code data-testid="direccion-conector" style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere", fontFamily: "'JetBrains Mono', monospace", fontSize: 13.5, background: "var(--wf-bg)", borderRadius: 10, padding: "10px 12px", color: "var(--wf-text)" }}>{DIRECCION_CONECTOR}</code>
          <button onClick={copiar} aria-label="Copiar la dirección" style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0, border: "none", borderRadius: 10, padding: "10px 14px", background: "#E8821E", color: "#16324F", fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: "inherit" }}>
            {copiado ? <Check size={16} /> : <Copy size={16} />} {copiado ? "Copiada" : "Copiar"}
          </button>
        </div>
      </div>

      <div role="tablist" aria-label="App de IA" style={{ display: "flex", gap: 6, background: "var(--wf-card)", boxShadow: "var(--wf-sombra)", borderRadius: 14, padding: 5, marginBottom: 12 }}>
        {APPS_IA.map((a) => (
          <button key={a.id} role="tab" aria-selected={a.id === app} onClick={() => setApp(a.id)}
            style={{ flex: 1, border: "none", borderRadius: 10, padding: "9px 6px", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", background: a.id === app ? "#E8821E" : "transparent", color: a.id === app ? "#16324F" : "var(--wf-text-2)" }}>
            {a.nombre}
          </button>
        ))}
      </div>

      <div role="tabpanel" style={tarjeta}>
        {elegida.aviso && <div style={{ fontSize: letra - 1, color: "#8A5A00", background: "rgba(232,130,30,0.12)", borderRadius: 10, padding: "10px 12px", marginBottom: 12, lineHeight: 1.5 }}>{elegida.aviso}</div>}
        <div style={{ fontSize: nuevo ? 15 : 13, fontWeight: 700, color: "var(--wf-text-2)", marginBottom: 10 }}>Cómo conectarlo en {elegida.nombre}</div>
        <ol style={{ margin: 0, paddingLeft: 20, fontSize: letra, color: "var(--wf-text)", lineHeight: 1.6 }}>
          {elegida.pasos.map((p, i) => (
            <li key={i} style={{ marginBottom: 4 }}>{partesConNegrita(p).map((t, k) => (t.negrita ? <strong key={k}>{t.texto}</strong> : <span key={k}>{t.texto}</span>))}</li>
          ))}
        </ol>
        {elegida.nota && <div style={{ fontSize: nuevo ? 13.5 : 12.5, color: "var(--wf-muted)", marginTop: 10, lineHeight: 1.5 }}>{elegida.nota}</div>}
      </div>

      {que && <div style={{ ...tarjeta, fontSize: nuevo ? 14.5 : 13.5, color: "var(--wf-text)", lineHeight: 1.5 }}>{que}</div>}
    </>
  );
}
