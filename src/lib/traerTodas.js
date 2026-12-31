// Supabase (PostgREST) devuelve como MÁXIMO 1000 filas por consulta, sin avisar: el resto simplemente
// no llega. Las cargas completas (todas las diapositivas de todas las canciones, todos los encargados
// de todos los eventos...) pasaban ese límite a medida que crecía el contenido de la iglesia, y lo que
// sobraba desaparecía en silencio — canciones con solo algunas diapositivas, y una diapositiva recién
// agregada en vivo que se "esfumaba" a los 2-3 segundos, cuando la recarga en tiempo real traía la
// lista cortada (reportado por Eldin, 2026-10-08).
//
// Esto pide la misma consulta por páginas hasta traerlas todas. `construir` arma la consulta de cero en
// cada página (un query builder de supabase-js no se puede reusar). La consulta debe tener un orden
// total siempre que se pueda (terminar en .order("id")) — si dos filas empatan, la base puede devolverlas en
// distinto orden entre página y página y repetir unas y saltarse otras.
//
// Si alguien guarda a media lectura, las filas se corren de lugar: una sale repetida y otra se salta (la parte o la
// diapositiva "no está" hasta la siguiente recarga; 2026-12-31). Por eso cada página empieza con la última fila de la
// anterior: si no es la misma, o alguna salió dos veces, se lee todo otra vez.
export const TAMANO_PAGINA = 1000;
const VECES = 6;
const clave = (f) => f.id ?? JSON.stringify(f);

export async function traerTodas(construir) {
  for (let vez = 1; ; vez++) {
    const filas = [];
    let pagina, seguidas = true;
    do {
      const desde = Math.max(filas.length - 1, 0);
      const { data, error } = await construir().range(desde, desde + TAMANO_PAGINA - 1);
      if (error) return { data: null, error };
      pagina = data || [];
      if (filas.length) seguidas = seguidas && pagina.length > 0 && clave(pagina[0]) === clave(filas[filas.length - 1]);
      filas.push(...(filas.length && seguidas ? pagina.slice(1) : pagina));
    } while (pagina.length === TAMANO_PAGINA && (seguidas || vez === VECES));
    if (filas.length < TAMANO_PAGINA && seguidas) return { data: filas, error: null };
    const unicas = [...new Map(filas.map((f) => [clave(f), f])).values()];
    if (vez === VECES || (seguidas && unicas.length === filas.length)) return { data: unicas, error: null };
  }
}
