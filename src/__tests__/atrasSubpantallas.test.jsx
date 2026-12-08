// @vitest-environment jsdom
// Atrás en sub-pantallas y asistentes (Eldin, 2026-12-07): una sección de Ajustes, la vista Plantillas,
// un paso del asistente… atrás regresa ahí en vez de saltar a la pestaña anterior (Inicio).
import React, { useState } from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { useSubpantalla, useCerrarConAtras, esPopPropio, cuandoListo, _reiniciarAtras } from "../lib/atras.js";

const esperar = () => act(() => new Promise((r) => setTimeout(r, 200)));
const atras = async () => { await act(async () => { window.history.back(); }); await esperar(); };

function Ajustes() {
  const [seccion, setSeccion] = useSubpantalla("ajustes-prueba", null);
  if (seccion) return <div>Sección {seccion}<button onClick={() => setSeccion(null)}>Volver a Ajustes</button></div>;
  return <div>Portada<button onClick={() => setSeccion("apariencia")}>Apariencia</button></div>;
}
function Asistente({ onCerrar }) {
  const [paso, setPaso] = useState(0);
  useCerrarConAtras(true, () => (paso > 0 ? setPaso(paso - 1) : onCerrar()));
  return <div role="dialog">Paso {paso}<button onClick={() => setPaso(paso + 1)}>Siguiente</button></div>;
}
function App() {
  const [pantalla, setPantalla] = useState("inicio");
  const [asistente, setAsistente] = useState(false);
  React.useEffect(() => {
    window.history.replaceState({ pantalla: "inicio" }, "");
    const alPop = (e) => { if (esPopPropio()) return; setPantalla(e.state?.pantalla || "inicio"); };
    window.addEventListener("popstate", alPop);
    return () => window.removeEventListener("popstate", alPop);
  }, []);
  const ir = (p) => { setPantalla(p); cuandoListo(() => window.history.pushState({ pantalla: p }, "")); };
  return (
    <div>
      <div>Pantalla: {pantalla}</div>
      <button onClick={() => ir("ajustes")}>Ir a Ajustes</button>
      <button onClick={() => ir("eventos")}>Ir a Eventos</button>
      <button onClick={() => setAsistente(true)}>Nuevo evento</button>
      {pantalla === "ajustes" && <Ajustes />}
      {asistente && <Asistente onCerrar={() => setAsistente(false)} />}
    </div>
  );
}

beforeEach(() => { _reiniciarAtras(); });
afterEach(() => cleanup());

describe("atrás en sub-pantallas", () => {
  it("desde una sección de Ajustes, atrás regresa a la portada de Ajustes y luego a la pestaña anterior", async () => {
    render(<App />);
    fireEvent.click(screen.getByText("Ir a Ajustes"));
    fireEvent.click(screen.getByText("Apariencia"));
    await esperar();
    expect(screen.getByText("Sección apariencia")).toBeTruthy();
    await atras();
    expect(screen.getByText("Portada")).toBeTruthy();
    expect(screen.getByText("Pantalla: ajustes")).toBeTruthy();
    await atras();
    expect(screen.getByText("Pantalla: inicio")).toBeTruthy();
  });

  it("la sección se recuerda: al regresar a Ajustes desde otra pestaña sigue abierta", async () => {
    render(<App />);
    fireEvent.click(screen.getByText("Ir a Ajustes"));
    fireEvent.click(screen.getByText("Apariencia"));
    await esperar();
    fireEvent.click(screen.getByText("Ir a Eventos"));
    await esperar();
    expect(screen.getByText("Pantalla: eventos")).toBeTruthy();
    await atras();
    expect(screen.getByText("Pantalla: ajustes")).toBeTruthy();
    expect(screen.getByText("Sección apariencia")).toBeTruthy();
    await atras();
    expect(screen.getByText("Portada")).toBeTruthy();
    await atras();
    expect(screen.getByText("Pantalla: inicio")).toBeTruthy();
  });

  it("el botón Volver a Ajustes no deja un atrás de sobra", async () => {
    render(<App />);
    fireEvent.click(screen.getByText("Ir a Ajustes"));
    fireEvent.click(screen.getByText("Apariencia"));
    await esperar();
    fireEvent.click(screen.getByText("Volver a Ajustes"));
    await esperar();
    await atras();
    expect(screen.getByText("Pantalla: inicio")).toBeTruthy();
  });

  it("en un asistente, atrás regresa un paso y solo cierra desde el primero", async () => {
    render(<App />);
    fireEvent.click(screen.getByText("Nuevo evento"));
    await esperar();
    fireEvent.click(screen.getByText("Siguiente"));
    fireEvent.click(screen.getByText("Siguiente"));
    expect(screen.getByText("Paso 2")).toBeTruthy();
    await atras();
    expect(screen.getByText("Paso 1")).toBeTruthy();
    await atras();
    expect(screen.getByText("Paso 0")).toBeTruthy();
    await atras();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Pantalla: inicio")).toBeTruthy();
  });
});

describe("pantalla encima sin cerrar la capa (Consola general desde Ajustes → Avanzado)", () => {
  it("al volver de la pantalla de encima, la sección sigue abierta; el siguiente atrás la cierra", async () => {
    function Gate() {
      const [vista, setVista] = useState("app");
      React.useEffect(() => {
        const alPop = (e) => { if (esPopPropio()) return; setVista(e.state?.screen === "consola" ? "consola" : "app"); };
        window.addEventListener("popstate", alPop);
        return () => window.removeEventListener("popstate", alPop);
      }, []);
      return (
        <>
          {vista === "consola" && <div>Consola general</div>}
          <div style={{ display: vista === "consola" ? "none" : "contents" }}>
            <App />
            <button onClick={() => { cuandoListo(() => window.history.pushState({ screen: "consola" }, "")); setVista("consola"); }}>Abrir consola</button>
          </div>
        </>
      );
    }
    render(<Gate />);
    fireEvent.click(screen.getByText("Ir a Ajustes"));
    fireEvent.click(screen.getByText("Apariencia"));
    await esperar();
    fireEvent.click(screen.getByText("Abrir consola"));
    await esperar();
    expect(screen.getByText("Consola general")).toBeTruthy();
    await atras();
    expect(screen.queryByText("Consola general")).toBeNull();
    expect(screen.getByText("Sección apariencia")).toBeTruthy();
    await atras();
    expect(screen.getByText("Portada")).toBeTruthy();
    await atras();
    expect(screen.getByText("Pantalla: inicio")).toBeTruthy();
  });
});
