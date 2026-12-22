// Iniciar sesión, crear la iglesia y las demás pantallas de acceso en el aspecto nuevo (Eldin, 2026-12-22): arriba la luz
// con el ícono, abajo una hoja blanca con el formulario grande. En la computadora, la hoja es una tarjeta en el centro.
// Los campos y botones de adentro son los de siempre; aquí solo crecen (reglas .wf-puerta-hoja en aspecto.css).
export default function PuertaNueva({ titulo, sub = null, children, abajo = null }) {
  return (
    <div className="wf-puerta">
      <div className="wf-puerta-luz wf-luz">
        <MarcaWF />
        <h1>{titulo}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div className="wf-puerta-hoja">{children}</div>
      {abajo && <div className="wf-puerta-abajo">{abajo}</div>}
    </div>
  );
}

// El ícono de WorshipFlow sobre su mismo azul (los trazos de public/worshipflow-icon.svg, sin el cuadro).
function MarcaWF({ size = 76 }) {
  return (
    <svg width={size} height={size} viewBox="250 210 450 540" fill="none" strokeLinecap="round" stroke="#E8821E" aria-hidden="true">
      <path d="M434 648 C 434 480, 446 370, 488 282" strokeWidth="36" />
      <g strokeWidth="24">
        <path d="M502 290 C 560 304, 594 292, 640 238" />
        <path d="M503 345 C 572 372, 612 354, 660 300" strokeOpacity=".6" />
        <path d="M523 405 C 588 428, 628 410, 674 360" strokeOpacity=".4" />
      </g>
      <ellipse cx="359" cy="664" rx="86" ry="58" transform="rotate(-18 359 664)" fill="#E8821E" stroke="none" />
    </svg>
  );
}
