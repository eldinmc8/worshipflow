// Notas y etiquetas por APARICIÓN de una parte (pedido de Eldin, 2026-12-05).
// Una canción puede repetir una parte en su orden (Verso 1 · Coro · Verso 2 · Coro): cada vez que
// aparece el Coro necesita su propia nota (ej. "coro 1: solo guitarra" vs "coro 2: termina en fuerte").
// Antes todas las apariciones compartían la clave de la parte y se pisaban entre sí.
//
// Regla: la primera aparición usa la clave de siempre (así las notas ya guardadas no se pierden) y
// cada repetición agrega "@2", "@3"… La clave es texto libre en notas_seccion.seccion_clave, sin
// cambios en la base de datos.

// → un objeto por posición del orden: { clave (la que se guarda), parte (la clave de la parte),
//   vez (1 = primera aparición, 2 = segunda…) }.
export function clavesDeOrden(order = []) {
  const vista = {};
  return order.map((parte) => {
    const vez = (vista[parte] || 0) + 1;
    vista[parte] = vez;
    return { clave: vez === 1 ? parte : `${parte}@${vez}`, parte, vez };
  });
}
