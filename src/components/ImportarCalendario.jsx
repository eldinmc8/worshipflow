import { useMemo, useRef, useState } from "react";
import { AlertCircle, Check, ChevronDown, Download, FileSpreadsheet, Minus, Upload } from "lucide-react";
import AsistentePasos, { EncabezadoPaso, Pildora, botonPie } from "./AsistentePasos.jsx";
import { Field, inputStyle } from "../pantallas/compartido.jsx";
import { hojasDeArchivo } from "../lib/leerExcel.js";
import { CAMPOS, actividadesDelLibro, analizarLibro, anioDelLibro, categoriasDe, plantillaCalendario } from "../lib/importarCalendario.js";
import { MONTH_ABBR, formatHora, monthLabelFromKey, todayLocal } from "../lib/dates.js";

// "Importar calendario" (Eldin, 2026-12-27): sube un Excel o CSV con las actividades y crea todos los
// eventos juntos. Pasos: Subir → Columnas → Revisar. Lo que se lee está en src/lib/importarCalendario.js.
const PASOS = [{ clave: "subir", nombre: "Subir" }, { clave: "columnas", nombre: "Columnas" }, { clave: "revisar", nombre: "Revisar" }];
const ERRORES = {
  EXCEL_VIEJO: "Este archivo es de un Excel antiguo (.xls) o tiene contraseña. Ábrelo en Excel, elige Guardar como → Libro de Excel (.xlsx), sin contraseña, y súbelo de nuevo.",
  NO_ES_EXCEL: "Ese archivo no es de Excel. Sube uno que termine en .xlsx o .csv, o descarga la plantilla de abajo y llénala.",
  DANADO: "No se pudo abrir ese archivo: parece dañado. Ábrelo en Excel, guárdalo de nuevo y vuelve a subirlo.",
  VACIO: "Ese archivo está vacío.",
  GRANDE: "Ese archivo es muy grande. Deja solo la hoja del calendario y vuelve a subirlo.",
};
const campo = { ...inputStyle, fontSize: 16, minHeight: 44 };
const tarjeta = { background: "var(--wf-card)", boxShadow: "var(--wf-sombra)", borderRadius: 18, padding: 14, boxSizing: "border-box" };
const suave = { fontSize: 13, color: "var(--wf-muted)", lineHeight: 1.4 };
const nota = { ...tarjeta, boxShadow: "none", background: "color-mix(in srgb, var(--wf-brand-accent) 13%, transparent)" };

function Casilla({ estado, onClick, etiqueta, disabled = false }) {
  const puesta = estado !== "no";
  return (
    <button type="button" role="checkbox" aria-checked={estado === "si" ? true : estado === "algo" ? "mixed" : false} aria-label={etiqueta} disabled={disabled} onClick={onClick}
      style={{ width: 44, height: 44, margin: "0 -4px 0 -10px", flexShrink: 0, border: "none", background: "transparent", padding: 0, display: "flex", alignItems: "center", justifyContent: "center", cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.4 : 1 }}>
      <span style={{ width: 24, height: 24, borderRadius: 8, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", background: puesta ? "var(--wf-brand-accent)" : "var(--wf-card)", color: "var(--wf-on-brand-accent, #fff)", border: puesta ? "none" : "2px solid var(--wf-border)" }}>
        {estado === "si" ? <Check size={16} strokeWidth={3} /> : estado === "algo" ? <Minus size={16} strokeWidth={3} /> : null}
      </span>
    </button>
  );
}

function FilaActividad({ a, abierta, onAbrir, onMarcar, onCambiar, primera }) {
  const [, m, d] = a.fecha ? a.fecha.split("-").map(Number) : [];
  return (
    <div style={{ borderTop: primera ? "none" : "1px solid var(--wf-divider)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0" }}>
        <Casilla estado={a.marcado ? "si" : "no"} etiqueta={`Crear ${a.titulo}`} disabled={!a.fecha || !a.titulo.trim()} onClick={onMarcar} />
        <button type="button" onClick={onAbrir} aria-expanded={abierta} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 12, background: "none", border: "none", padding: 0, textAlign: "left", cursor: "pointer", color: "inherit", fontFamily: "inherit" }}>
          <span style={{ width: 46, height: 46, borderRadius: 14, background: "var(--wf-hover)", flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", lineHeight: 1.15 }}>
            <b style={{ fontSize: 17, fontWeight: 800, color: "var(--wf-heading)" }}>{d || "?"}</b>
            <span style={{ fontSize: 10.5, fontWeight: 800, color: "var(--wf-muted)" }}>{m ? MONTH_ABBR[m - 1] : ""}</span>
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 14.5, fontWeight: 700, lineHeight: 1.3, overflowWrap: "anywhere" }}>{a.titulo || "Sin nombre"}</span>
            <span style={{ ...suave, display: "block" }}>{[a.fecha ? formatHora(a.hora) || "Sin hora" : a.texto || "Sin fecha", a.lugar].filter(Boolean).join(" · ")}</span>
            {a.repetido && <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "var(--wf-active-text)" }}>Ya existe</span>}
            {a.largo && <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "var(--wf-active-text)" }}>Dura varios días: {a.texto}</span>}
          </span>
          <ChevronDown size={18} color="var(--wf-faint)" aria-hidden="true" style={{ flexShrink: 0, transform: abierta ? "rotate(180deg)" : "none" }} />
        </button>
      </div>
      {abierta && (
        <div style={{ display: "grid", gap: 12, padding: "4px 0 16px" }}>
          <Field label="Nombre"><input aria-label="Nombre" value={a.titulo} onChange={(e) => onCambiar({ titulo: e.target.value })} style={campo} /></Field>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 12 }}>
            <Field label="Fecha"><input aria-label="Fecha" type="date" value={a.fecha || ""} onChange={(e) => onCambiar({ fecha: e.target.value || null, marcado: !!e.target.value })} style={campo} /></Field>
            <Field label="Hora"><input aria-label="Hora" type="time" value={a.hora || ""} onChange={(e) => onCambiar({ hora: e.target.value || null })} style={campo} /></Field>
          </div>
          <Field label="Lugar"><input aria-label="Lugar" value={a.lugar} onChange={(e) => onCambiar({ lugar: e.target.value })} style={campo} /></Field>
        </div>
      )}
    </div>
  );
}

// onCrear(lista, onProgreso) guarda y devuelve { creados, fallidos }; al terminar bien, quien la llama la cierra.
export default function ImportarCalendario({ eventos = [], onCrear, onCerrar }) {
  const inputRef = useRef(null);
  const [paso, setPaso] = useState(0);
  const [archivo, setArchivo] = useState("");
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState(null);
  const [libro, setLibro] = useState(null);
  const [columnas, setColumnas] = useState({});
  const [anio, setAnio] = useState(null);
  const [cambios, setCambios] = useState({}); // id → lo que la persona corrigió o marcó
  const [abierta, setAbierta] = useState(null);
  const [verSinDia, setVerSinDia] = useState(false);
  const [creando, setCreando] = useState(null); // { hechos, total }
  // Los eventos que había al abrir: mientras se crean, los nuevos no deben salir como "Ya existe".
  const [yaHabia] = useState(eventos);

  const leido = useMemo(() => (libro && anio ? actividadesDelLibro(libro, columnas, { anio, eventos: yaHabia }) : { filas: [], sinAnio: false }), [libro, columnas, anio, yaHabia]);
  const filas = useMemo(() => leido.filas.map((f) => ({ ...f, ...cambios[f.id], sinDia: !f.fecha })), [leido, cambios]);
  const conDia = filas.filter((f) => !f.sinDia);
  const sinDia = filas.filter((f) => f.sinDia);
  const faltanDia = sinDia.filter((f) => !f.fecha).length;
  const marcadas = filas.filter((f) => f.marcado && f.fecha && f.titulo.trim());
  const categorias = useMemo(() => categoriasDe(leido.filas), [leido]);
  const meses = useMemo(() => {
    const mapa = new Map();
    // El mes es el que se leyó: así una fila no salta de lugar mientras se corrige su fecha.
    leido.filas.filter((f) => f.fecha).forEach((f) => { const k = f.fecha.slice(0, 7); mapa.set(k, [...(mapa.get(k) || []), f]); });
    return [...mapa].sort(([a], [b]) => a.localeCompare(b)).map(([k, l]) => [k, l.slice().sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora || "").localeCompare(b.hora || "")).map((f) => f.id)]);
  }, [leido]);
  const porId = new Map(filas.map((f) => [f.id, f]));

  const cambiar = (id, patch) => setCambios((c) => ({ ...c, [id]: { ...c[id], ...patch } }));
  const marcarCategoria = (nombre, si) => setCambios((c) => {
    const n = { ...c };
    conDia.filter((f) => (f.categoria || "Sin categoría") === nombre).forEach((f) => { n[f.id] = { ...n[f.id], marcado: si && !f.repetido }; });
    return n;
  });
  const reiniciar = () => { setCambios({}); setAbierta(null); };

  const elegir = async (file) => {
    if (!file) return;
    setError(null); setLeyendo(true);
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error("GRANDE");
      const analizado = analizarLibro(hojasDeArchivo(file.name, new Uint8Array(await file.arrayBuffer())));
      setLibro(analizado);
      setColumnas(analizado.hojas[analizado.elegidas[0]].columnas);
      setAnio(anioDelLibro(analizado, file.name, todayLocal()));
      setArchivo(file.name);
      reiniciar();
      setPaso(1);
    } catch (e) {
      if (!ERRORES[e?.message]) console.warn("No se pudo leer el calendario", e);
      setLibro(null); setArchivo("");
      setError(ERRORES[e?.message] || "No se pudo leer ese archivo. Prueba guardándolo de nuevo en Excel.");
    } finally { setLeyendo(false); }
  };
  const bajarPlantilla = () => {
    const url = URL.createObjectURL(new Blob([plantillaCalendario()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a");
    a.href = url; a.download = "Plantilla calendario WorshipFlow.xlsx";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const alternarHoja = (i) => {
    const nuevas = libro.elegidas.includes(i) ? libro.elegidas.filter((x) => x !== i) : [...libro.elegidas, i].sort((a, b) => a - b);
    if (!nuevas.length) return;
    // Si cambia la hoja principal, se vuelven a reconocer sus columnas.
    if (nuevas[0] !== libro.elegidas[0]) setColumnas(libro.hojas[nuevas[0]].columnas);
    setLibro({ ...libro, elegidas: nuevas });
    reiniciar();
  };
  const crear = async () => {
    const lista = marcadas.map((f) => ({ date: f.fecha, title: f.titulo.trim(), hora: f.hora || null, location: f.lugar.trim() || "Por definir" })).sort((a, b) => a.date.localeCompare(b.date));
    setCreando({ hechos: 0, total: lista.length }); setError(null);
    try {
      const r = await onCrear(lista, (hechos) => setCreando({ hechos, total: lista.length }));
      if (!r?.creados) setError("No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.");
    } catch (e) {
      console.warn("No se pudo importar el calendario", e);
      setError("No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.");
    } finally { setCreando(null); }
  };

  const hoja = libro?.hojas[libro.elegidas[0]];
  const faltaColumna = libro && (columnas.fecha == null || columnas.nombre == null);
  const hojasConDatos = libro ? libro.hojas.map((h, i) => ({ h, i })).filter(({ h, i }) => h.conFecha > 0 || libro.elegidas.includes(i)) : [];
  const muestraDe = (id) => {
    const vistos = [];
    for (const f of leido.filas) {
      const v = id === "fecha" ? f.texto : id === "nombre" ? f.titulo : id === "hora" ? formatHora(f.hora) : id === "lugar" ? f.lugar : f.categoria;
      if (v && !vistos.includes(v)) vistos.push(v);
      if (vistos.length === (id === "nombre" ? 2 : 3)) break;
    }
    return vistos.join(" · ");
  };
  const puedeSeguir = paso === 0 ? !!libro && !leyendo : paso === 1 ? !faltaColumna && filas.length > 0 : marcadas.length > 0;
  const falta = paso === 0 ? "Elige tu archivo" : paso === 1 ? (faltaColumna ? "Falta la fecha o el nombre" : "No se encontraron actividades") : "Marca al menos una";
  const aviso = error && (
    <div role="alert" style={{ ...tarjeta, boxShadow: "none", marginTop: 12, background: "color-mix(in srgb, #C23B32 10%, transparent)", display: "flex", gap: 10, fontSize: 14, lineHeight: 1.45 }}>
      <AlertCircle size={19} color="#C23B32" style={{ flexShrink: 0, marginTop: 1 }} /> <span>{error}</span>
    </div>
  );
  const fila = (id, i) => {
    const a = porId.get(id);
    return a && <FilaActividad key={id} a={a} primera={i === 0} abierta={abierta === id} onAbrir={() => setAbierta(abierta === id ? null : id)} onMarcar={() => cambiar(id, { marcado: !a.marcado })} onCambiar={(p) => cambiar(id, p)} />;
  };

  return (
    <AsistentePasos titulo="Importar calendario" pasos={PASOS} paso={paso} onPaso={setPaso} onCerrar={onCerrar} puedeSeguir={puedeSeguir} falta={falta} onFinal={crear} ocupado={!!creando}
      textoFinal={creando ? `Creando ${creando.hechos} de ${creando.total}…` : `Crear ${marcadas.length} ${marcadas.length === 1 ? "evento" : "eventos"}`}>
      {paso === 0 && (
        <>
          <EncabezadoPaso titulo="Sube tu calendario" ayuda="La app lo lee y te muestra todo antes de guardar." />
          <input ref={inputRef} type="file" aria-label="Archivo del calendario" accept=".xlsx,.xlsm,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv" hidden onChange={(e) => { elegir(e.target.files?.[0]); e.target.value = ""; }} />
          <button type="button" disabled={leyendo} onClick={() => inputRef.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); elegir(e.dataTransfer.files?.[0]); }}
            style={{ width: "100%", border: "2px dashed var(--wf-border)", background: "var(--wf-card)", borderRadius: 20, padding: "32px 16px", cursor: "pointer", fontFamily: "inherit", color: "inherit", display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <span style={{ width: 58, height: 58, borderRadius: 18, background: "color-mix(in srgb, var(--wf-brand-accent) 15%, transparent)", color: "var(--wf-brand-accent)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 8 }}>{archivo ? <FileSpreadsheet size={27} /> : <Upload size={27} />}</span>
            <span style={{ fontSize: 17, fontWeight: 800, overflowWrap: "anywhere" }}>{leyendo ? "Leyendo…" : archivo || "Elegir archivo"}</span>
            <span style={suave}>{archivo ? "Toca para cambiarlo" : "Excel o CSV"}</span>
          </button>
          {aviso}
          <div style={{ ...tarjeta, marginTop: 12 }}>
            <div style={{ fontSize: 14.5, fontWeight: 700 }}>¿Lo tienes en Google Sheets?</div>
            <div style={suave}>Ábrelo, elige Archivo → Descargar → Microsoft Excel, y súbelo aquí.</div>
          </div>
          <div style={{ ...tarjeta, marginTop: 12 }}>
            <div style={{ fontSize: 14.5, fontWeight: 700 }}>¿Lo tienes en papel, Word o PDF?</div>
            <div style={{ ...suave, marginBottom: 10 }}>Descarga nuestra plantilla de Excel y llénala con la fecha, la hora, el nombre y el lugar.</div>
            <button type="button" onClick={bajarPlantilla} style={{ ...botonPie, minHeight: 44, border: "none", background: "var(--wf-hover)", color: "var(--wf-text)" }}><Download size={17} /> Descargar plantilla</button>
          </div>
        </>
      )}

      {paso === 1 && libro && (
        <>
          <EncabezadoPaso titulo="¿Lo leímos bien?" ayuda={faltaColumna ? "No reconocimos todas las columnas. Dinos cuál es cada una." : `Encontramos ${filas.length} ${filas.length === 1 ? "actividad" : "actividades"}. Toca una fila si hay que cambiar la columna.`} />
          {hojasConDatos.length > 1 && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ ...suave, fontWeight: 700, marginBottom: 8 }}>¿Qué hojas quieres leer?</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{hojasConDatos.map(({ h, i }) => <Pildora key={i} activo={libro.elegidas.includes(i)} onClick={() => alternarHoja(i)}>{h.nombre || `Hoja ${i + 1}`}</Pildora>)}</div>
            </div>
          )}
          {leido.sinAnio && anio && (
            <div style={{ ...nota, marginBottom: 10 }}>
              <div style={{ fontSize: 14.5, fontWeight: 700 }}>¿De qué año es?</div>
              <div style={{ ...suave, marginBottom: 10 }}>Las fechas no lo traen escrito.</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {[...new Set([todayLocal().getFullYear(), todayLocal().getFullYear() + 1, anio])].sort().map((a) => <Pildora key={a} activo={anio === a} onClick={() => { setAnio(a); reiniciar(); }}>{a}</Pildora>)}
              </div>
            </div>
          )}
          {CAMPOS.map((c) => {
            const puesta = columnas[c.id] != null;
            const muestra = puesta ? muestraDe(c.id) : "";
            return (
              <label key={c.id} style={{ ...tarjeta, position: "relative", display: "flex", alignItems: "center", gap: 10, marginBottom: 9, cursor: "pointer", outline: c.obligatorio && !puesta ? "2px solid #C23B32" : "none" }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ ...suave, display: "block", fontSize: 12.5 }}>{c.nombre}{c.obligatorio ? "" : " (opcional)"}</span>
                  <span style={{ display: "block", fontSize: 15.5, fontWeight: 700, overflowWrap: "anywhere" }}>{puesta ? `Columna “${hoja.titulos[columnas[c.id]]}”` : c.obligatorio ? "Toca para elegirla" : "No viene en el archivo"}</span>
                  {muestra && <span style={{ ...suave, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{muestra}</span>}
                </span>
                {puesta && <Check size={19} color="#1F8A73" strokeWidth={3} aria-hidden="true" />}
                <ChevronDown size={18} color="var(--wf-faint)" aria-hidden="true" />
                <select aria-label={`Columna de ${c.nombre}`} value={puesta ? columnas[c.id] : ""} onChange={(e) => { setColumnas({ ...columnas, [c.id]: e.target.value === "" ? null : Number(e.target.value) }); reiniciar(); }}
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer", fontSize: 16 }}>
                  <option value="">{c.obligatorio ? "Elige la columna" : "No viene en el archivo"}</option>
                  {hoja.titulos.map((t, i) => <option key={i} value={i}>{t}</option>)}
                </select>
              </label>
            );
          })}
        </>
      )}

      {paso === 2 && (
        <fieldset disabled={!!creando} style={{ border: "none", padding: 0, margin: 0, minWidth: 0 }}>
          <EncabezadoPaso titulo="Revisa antes de guardar" ayuda="Desmarca lo que no quieras. Toca uno para corregirlo." />
          {aviso && <div style={{ marginBottom: 12 }}>{aviso}</div>}
          {categorias.length > 0 && (
            <div style={{ ...tarjeta, padding: "4px 14px", marginBottom: 12 }}>
              {categorias.map((c, i) => {
                const suyas = conDia.filter((f) => (f.categoria || "Sin categoría") === c.nombre);
                const n = suyas.filter((f) => f.marcado).length;
                const estado = n === 0 ? "no" : n === suyas.length ? "si" : "algo";
                return (
                  <div key={c.nombre} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 46, borderTop: i ? "1px solid var(--wf-divider)" : "none" }}>
                    <Casilla estado={estado} etiqueta={`Categoría ${c.nombre}`} onClick={() => marcarCategoria(c.nombre, estado === "no")} />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 14.5, fontWeight: 700, overflowWrap: "anywhere" }}>{c.nombre}</span>
                    <span style={suave}>{c.total}</span>
                  </div>
                );
              })}
            </div>
          )}
          {sinDia.length > 0 && (
            <div style={{ ...nota, marginBottom: 12 }}>
              <button type="button" aria-expanded={verSinDia} onClick={() => setVerSinDia((v) => !v)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, background: "none", border: "none", padding: 0, textAlign: "left", cursor: "pointer", color: "inherit", fontFamily: "inherit" }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 14.5, fontWeight: 700 }}>{!faltanDia ? "Ya todas tienen día" : faltanDia === 1 ? "1 no tiene día" : `${faltanDia} no tienen día`}</span>
                  <span style={{ ...suave, display: "block" }}>{sinDia[0].texto ? `Dicen, por ejemplo, “${sinDia[0].texto}”. ` : ""}No entran si no les pones fecha.</span>
                </span>
                <span style={{ fontSize: 14, fontWeight: 800, color: "var(--wf-active-text)" }}>{verSinDia ? "Ocultar" : "Ver"}</span>
              </button>
              {verSinDia && <div style={{ marginTop: 8 }}>{sinDia.map((f, i) => fila(f.id, i))}</div>}
            </div>
          )}
          {meses.map(([k, ids]) => (
            <section key={k} style={{ marginTop: 18 }}>
              <h3 style={{ fontSize: 14, fontWeight: 800, color: "var(--wf-muted)", margin: "0 0 8px" }}>{monthLabelFromKey(k)}</h3>
              <div style={{ ...tarjeta, padding: "2px 14px" }}>{ids.map(fila)}</div>
            </section>
          ))}
        </fieldset>
      )}
    </AsistentePasos>
  );
}
