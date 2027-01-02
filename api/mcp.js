// Conector de WorshipFlow para Claude (2027-01-01): la dirección que cada persona pega en su Claude es
// https://app.worshipflowapp.com/mcp (vercel.json la manda aquí). Todo el trabajo está en api/_conector/.
import { atender } from "./_conector/protocolo.js";
import { configSupabase } from "./_conector/datos.js";
import { baseDe } from "./_conector/base.js";

export default async function handler(req, res) {
  const r = await atender(
    { metodo: req.method, cabeceras: req.headers, cuerpo: req.body, base: baseDe(req.headers) },
    { config: configSupabase() },
  );
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
  res.status(r.status).send(r.body);
}
