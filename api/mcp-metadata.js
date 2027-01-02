// Datos para que Claude sepa dónde inicia sesión la persona (RFC 9728): el inicio de sesión de Supabase de WorshipFlow.
// vercel.json manda aquí /.well-known/oauth-protected-resource y /.well-known/oauth-protected-resource/mcp.
import { metadatosRecurso } from "./_conector/protocolo.js";
import { configSupabase } from "./_conector/datos.js";
import { baseDe } from "./_conector/base.js";

export default function handler(req, res) {
  res.setHeader("Cache-Control", "public, max-age=300");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.status(200).json(metadatosRecurso(baseDe(req.headers), configSupabase()));
}
