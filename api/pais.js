// País de quien visita (2026-12-05): Vercel ya trae el país de la conexión en la cabecera x-vercel-ip-country.
// La página de pago lo usa para no abrir Paddle donde Paddle no trabaja (ver src/lib/paisesSinPaddle.js).
export default function handler(req, res) {
  const pais = String(req.headers["x-vercel-ip-country"] || "").toUpperCase().slice(0, 2) || null;
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ pais });
}
