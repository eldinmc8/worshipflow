import { PAISES_TELEFONO, paisTelefono } from "../lib/telefonoWhatsapp.js";

// Campo "Tu WhatsApp" (Eldin, 2026-12-20): país (con su código) + número. Lo usan Crear mi iglesia, el formulario de
// SinIglesia (correo confirmado o Google) y Ajustes → Mi WhatsApp. El número se arma y se revisa con armarTelefono.
const ejemplo = (pais) => {
  const largo = paisTelefono(pais)?.largos?.[0];
  if (largo === 8) return "Ej. 5555 1234";
  if (largo === 10) return "Ej. 555 123 4567";
  if (largo === 9) return "Ej. 555 123 456";
  if (largo === 7) return "Ej. 555 1234";
  return "Tu número";
};

export default function CampoWhatsapp({ pais, onPais, numero, onNumero, estiloCampo, estiloLabel, etiqueta = "Tu WhatsApp", nota = true, autoFocus = false }) {
  return (
    <div>
      <label htmlFor="wf-campo-whatsapp" style={estiloLabel}>{etiqueta}</label>
      <div style={{ display: "flex", gap: 8 }}>
        <select aria-label="País de tu número" value={pais || ""} onChange={(e) => onPais(e.target.value)}
          style={{ ...estiloCampo, width: "42%", flexShrink: 0, paddingRight: 6, cursor: "pointer" }}>
          {!pais && <option value="">País</option>}
          {PAISES_TELEFONO.map((p) => <option key={p.id} value={p.id}>+{p.codigo} · {p.nombre}</option>)}
        </select>
        <input id="wf-campo-whatsapp" type="tel" inputMode="tel" autoComplete="tel-national" required autoFocus={autoFocus}
          placeholder={ejemplo(pais)} value={numero} onChange={(e) => onNumero(e.target.value)}
          style={{ ...estiloCampo, flex: 1, minWidth: 0 }} />
      </div>
      {nota && (
        <div style={{ fontSize: 11.5, color: "var(--wf-muted)", marginTop: 5, lineHeight: 1.4 }}>
          Para ayudarte a empezar por WhatsApp. Solo lo ve el equipo de WorshipFlow.
        </div>
      )}
    </div>
  );
}
