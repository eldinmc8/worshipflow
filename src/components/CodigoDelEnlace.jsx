// Código de invitación que viene en el enlace (?crear-iglesia&codigo=...). Desde el 2026-11-30 (pedido de Eldin) el
// registro no pide código: el campo ya no se muestra. Solo quien abre un enlace con código (una iglesia específica o
// una promoción) ve esta nota, y el código se manda solo a crear-iglesia. Si el servidor lo rechaza (mal escrito,
// usado o vencido), "Crear sin el código" lo quita para que pueda seguir.
export default function CodigoDelEnlace({ codigo, hayError, onQuitar }) {
  if (!String(codigo || "").trim()) return null;
  return (
    <div style={{ fontSize: 12.5, color: "#1F8A73", background: "rgba(31,138,115,0.08)", borderRadius: 10, padding: "8px 12px", lineHeight: 1.45, display: "flex", flexDirection: "column", gap: 4 }}>
      <span>✓ Tu enlace trae un beneficio (código <b>{String(codigo).trim()}</b>). Se aplica solo al crear tu iglesia.</span>
      {hayError && (
        <button type="button" onClick={onQuitar} style={{ background: "none", border: "none", padding: 0, color: "var(--wf-muted)", fontSize: 12.5, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit", alignSelf: "flex-start" }}>
          Crear sin el código
        </button>
      )}
    </div>
  );
}

// crear-iglesia todavía dice "deja el campo vacío" cuando rechaza el código; ya no hay campo, así que se explica
// con lo que sí ve la persona.
export function mensajeErrorCodigo(mensaje) {
  const m = String(mensaje || "");
  if (!/c[oó]digo de invitaci[oó]n/i.test(m)) return m;
  // Vencido (Eldin, 2026-12-05: se vencieron todos los códigos sin usar): se dice que el beneficio expiró.
  if (/venci[oó]/i.test(m)) return `El beneficio de tu enlace ya expiró. Toca "Crear sin el código" para registrarte de forma normal.`;
  const motivo = /ya se us[oó]/i.test(m) ? "ya se usó" : "no es válido";
  return `El código de tu enlace ${motivo}. Toca "Crear sin el código" para crear tu iglesia de todos modos.`;
}
