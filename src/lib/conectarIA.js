// Ajustes → "Conectar con tu IA" (Eldin, 2027-01-02). La misma dirección sirve en Claude, ChatGPT y Gemini porque los
// tres aceptan conectores MCP remotos con inicio de sesión (ver api/mcp.js y ConsentimientoOAuth.jsx).
export const DIRECCION_CONECTOR = "https://app.worshipflowapp.com/mcp";

// Lo que la IA puede hacer según el plan de la iglesia (mismo criterio que api/_conector/escritura.js).
export function textoQuePuedeHacer(plan) {
  if (!plan) return "";
  const arma = !plan.sin_plan && ["ministerio", "crecimiento", "iglesia"].includes(plan.plan);
  return arma
    ? "Tu IA podrá ver tus cultos, tus asignaciones, el cancionero y los bosquejos, y también armar el orden del culto y dejar bosquejos como borrador, si tu rol lo permite. No puede borrar nada ni asignar personas."
    : "Tu IA podrá ver tus cultos, tus asignaciones, el cancionero y los bosquejos. Armar el culto desde la IA viene con los planes Ministerio, Crecimiento e Iglesia.";
}

// Pasos por app, revisados el 2027-01-02 en las páginas oficiales:
// Claude: claude.com/docs/connectors/custom/add-unlisted · ChatGPT: developers.openai.com/api/docs/guides/developer-mode ·
// Gemini: support.google.com/gemini/answer/17209137. Los menús van con el nombre en inglés entre paréntesis cuando la app
// puede estar en inglés. **texto** = negrita.
export const APPS_IA = [
  {
    id: "claude",
    nombre: "Claude",
    pasos: [
      "En claude.ai o en la app de computadora, abre **Personalizar** y luego **Conectores** (Customize › Connectors).",
      "Toca **Agregar conector personalizado** (Add custom connector).",
      "Pega la dirección de arriba y toca **Agregar** (Add).",
      "Toca **Conectar** (Connect), entra con tu cuenta de WorshipFlow y toca **Permitir**.",
      "Listo. Pregúntale, por ejemplo: ¿qué cultos tengo esta semana?",
    ],
    nota: "En el plan gratis de Claude se puede agregar un conector personalizado. En cuentas de equipo de Claude, lo agrega quien administra la organización.",
  },
  {
    id: "chatgpt",
    nombre: "ChatGPT",
    pasos: [
      "En chatgpt.com desde la computadora, abre **Plugins**.",
      "Toca **+** y luego **Add custom MCP server**.",
      "Ponle de nombre **WorshipFlow** y en **Server URL** pega la dirección de arriba.",
      "En la forma de entrar, elige **OAuth**.",
      "Acepta el aviso (**I understand and want to continue**) y toca **Create as a plugin**.",
      "Instálalo desde tus plugins, entra con tu cuenta de WorshipFlow y toca **Permitir**.",
    ],
    nota: "Depende de tu plan de ChatGPT y, en cuentas de trabajo, de lo que permita quien la administra.",
  },
  {
    id: "gemini",
    nombre: "Gemini",
    aviso: "Por ahora Gemini solo deja agregar apps propias a mayores de 18 años en Estados Unidos, con una cuenta personal de Google y la app en inglés.",
    pasos: [
      "En gemini.google.com desde la computadora, abre **Settings** (abajo) y luego **Connected Apps**. Si no lo ves, entra primero a **Personal Intelligence**.",
      "En **Custom apps**, toca **Add a custom app**.",
      "Pega la dirección de arriba y toca **Next**.",
      "Sigue los pasos en pantalla: entra con tu cuenta de WorshipFlow y toca **Permitir**.",
    ],
    nota: "Después de conectarlo en la computadora, también funciona en la app de Gemini del celular.",
  },
];

// "**a** b" → [{ negrita: true, texto: "a" }, { negrita: false, texto: " b" }]
export function partesConNegrita(texto) {
  return String(texto).split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((p) => (p.startsWith("**") && p.endsWith("**") ? { negrita: true, texto: p.slice(2, -2) } : { negrita: false, texto: p }));
}
