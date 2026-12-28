// @vitest-environment jsdom
import React from "react"; // eslint-disable-line no-unused-vars
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { crearBase, en, hace } from "./apoyo/baseConsola.js";

// La consola de iglesias completa, con una base de mentira (apoyo/baseConsola.js).
let base;
vi.mock("../lib/supabaseClient.js", () => ({ supabase: { from: (t) => base.from(t), rpc: (n, p) => base.rpc(n, p) }, callUsersFunction: (n, d) => base.funcion(n, d) }));
const dialogos = { confirmar: true, escribir: null, preguntas: [] };
vi.mock("../lib/confirm.js", () => ({ confirmDialog: vi.fn(async (t) => { dialogos.preguntas.push(t); return dialogos.confirmar; }), promptDialog: vi.fn(async (t) => { dialogos.preguntas.push(t); return dialogos.escribir; }) }));
const { default: PlataformaAdmin } = await import("../PlataformaAdmin.jsx");
const { default: ToastHost } = await import("../ToastHost.jsx");
const { _reiniciarAtras } = await import("../lib/atras.js");
const { olvidarCupones } = await import("../lib/cupones.js");

const copiado = vi.fn(async () => {});
beforeEach(() => {
  base = crearBase(); localStorage.clear(); _reiniciarAtras(); copiado.mockClear(); olvidarCupones();
  Object.assign(dialogos, { confirmar: true, escribir: null, preguntas: [] });
  window.scrollTo = vi.fn(); Object.defineProperty(navigator, "clipboard", { value: { writeText: copiado }, configurable: true });
});
afterEach(cleanup);

const boton = (name, en = screen) => en.getByRole("button", { name });
const tocar = (name, en) => fireEvent.click(boton(name, en));
const abrirConsola = async (props) => { render(<><ToastHost /><PlataformaAdmin onExit={() => {}} {...props} /></>); await screen.findByRole("navigation", { name: "Consola" }); await waitFor(() => expect(screen.queryByRole("status", { name: "Cargando" })).toBeNull()); };
const seccion = (name) => screen.getByRole("region", { name });
const abrirIglesia = async (nombre) => { await abrirConsola(); tocar("Iglesias"); tocar(new RegExp(nombre)); await screen.findByRole("heading", { level: 1, name: nombre }); };
const fila = (id) => base.tablas.iglesias.find((i) => i.id === id);
const enlace = (name) => decodeURIComponent(screen.getByRole("link", { name }).getAttribute("href"));

describe("Hoy", () => {
  it("dice qué hay que atender y por qué, con lo más urgente primero", async () => {
    await abrirConsola();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent.trim())).toEqual(["1 iglesia en vivo", "No pasó el cobro", "Se les vence el beneficio", "Se les acaba la prueba", "Opiniones por aprobar"]);
    expect(within(seccion("No pasó el cobro")).getByText("$29.99 al mes, falló hace 3 días")).toBeTruthy();
    expect(within(seccion("Se les vence el beneficio")).getByText("6 meses gratis sin activar")).toBeTruthy();
    expect(within(seccion("Se les acaba la prueba")).getByText("Termina mañana")).toBeTruthy();
    expect(within(seccion("En vivo ahora")).getByText("Culto de prueba")).toBeTruthy();
    expect(within(seccion("En vivo ahora")).getByText("hace 25 min")).toBeTruthy();
    // Ni la que va bien, ni la que ya dejó vencer su beneficio: Eldin decidió no dar prórroga (2026-12-28).
    expect(screen.queryByText("Iglesia Viva")).toBeNull();
    expect(screen.queryByText("Iglesia Vencida")).toBeNull();
    expect(screen.queryByText(/prórroga/i)).toBeNull();
  });

  it("«Listo» la quita, queda guardado y se puede deshacer", async () => {
    await abrirConsola();
    tocar("Listo, ya atendí a Iglesia Cobro");
    expect(screen.queryByText("Iglesia Cobro")).toBeNull();
    await waitFor(() => expect(base.tablas.consola_atendidos).toHaveLength(1));
    tocar("Deshacer");
    expect(screen.getByText("Iglesia Cobro")).toBeTruthy();
    await waitFor(() => expect(base.tablas.consola_atendidos).toHaveLength(0));
  });

  it("al marcar varias seguidas los avisos no se amontonan", async () => {
    await abrirConsola();
    tocar("Listo, ya atendí a Iglesia Cobro"); tocar("Listo, ya atendí a Iglesia Prueba");
    expect(screen.queryByText("Listo con Iglesia Cobro.")).toBeNull();
    expect(screen.getByText("Listo con Iglesia Prueba.")).toBeTruthy();
  });

  it("con todo atendido lo dice", async () => {
    base.tablas.iglesias = base.tablas.iglesias.filter((i) => ["ig-1", "ig-7"].includes(i.id)); base.tablas.opiniones = []; base.tablas.sesiones_en_vivo = [];
    await abrirConsola();
    expect(screen.getByText("Todo atendido")).toBeTruthy();
  });

  it("sin el SQL nuevo todo sigue andando: «Listo» se guarda en el equipo y no salen notas", async () => {
    base = crearBase({ conSql: false });
    await abrirConsola();
    tocar("Listo, ya atendí a Iglesia Cobro");
    await waitFor(() => expect(localStorage.getItem("wf_consola_atendidos")).toMatch(/fallo:ig-2/));
    cleanup(); _reiniciarAtras(); await abrirConsola();
    expect(screen.queryByText("Iglesia Cobro")).toBeNull();
    tocar("Iglesias"); tocar(/Iglesia Viva/);
    expect(await screen.findByText(/entraron esta semana/)).toBeTruthy();
    expect(screen.queryByText("Mis notas")).toBeNull();
  });
});

describe("dar más días", () => {
  it("alarga la prueba, sale de Hoy y «Deshacer» la deja como estaba", async () => {
    await abrirConsola();
    const antes = fila("ig-4").plan_vence;
    tocar("Más días"); tocar(/\+14/); tocar("Dar 14 días más");
    await waitFor(() => expect(fila("ig-4").plan_vence).not.toBe(antes));
    expect(new Date(fila("ig-4").plan_vence).toDateString()).toBe(new Date(en(15)).toDateString());
    expect(fila("ig-4")).toMatchObject({ en_prueba: true, plan: "iglesia" });
    await waitFor(() => expect(screen.queryByText("Iglesia Prueba")).toBeNull());
    fireEvent.click(await screen.findByRole("button", { name: "Deshacer" }));
    await waitFor(() => expect(fila("ig-4").plan_vence).toBe(antes));
    expect(screen.getByText("Iglesia Prueba")).toBeTruthy();
  });

  it("si no se pudo guardar, avisa y se ve como estaba", async () => {
    await abrirConsola();
    base.fallar = "update";
    tocar("Más días"); tocar("Dar 7 días más");
    expect(await screen.findByText(/No se pudo guardar el cambio/)).toBeTruthy();
    expect(screen.getByText("Iglesia Prueba")).toBeTruthy();
  });

  it("a la que le falló el cobro y ya quedó en Gratis, los días le devuelven el plan", async () => {
    Object.assign(fila("ig-2"), { plan: "gratis", plan_vence: null, grupo_beneficio: "fase_1", beneficio_activado_en: hace(200) });
    await abrirIglesia("Iglesia Cobro");
    tocar(/Dar más días/);
    expect(screen.getByText("Tendrá el plan Iglesia hasta el")).toBeTruthy();
    tocar("Dar 7 días más");
    await waitFor(() => expect(fila("ig-2").plan).toBe("iglesia"));
    expect(new Date(fila("ig-2").plan_vence).toDateString()).toBe(new Date(en(7)).toDateString());
    fireEvent.click(await screen.findByRole("button", { name: "Deshacer" }));
    await waitFor(() => expect(fila("ig-2")).toMatchObject({ plan: "gratis", plan_vence: null }));
  });

  it("la prórroga del beneficio está en la ficha, para usarla cuando él quiera", async () => {
    await abrirIglesia("Iglesia Vencida");
    tocar(/Dar prórroga/); tocar("Dar 7 días más");
    await waitFor(() => expect(new Date(fila("ig-6").beneficio_plazo_hasta).toDateString()).toBe(new Date(en(7)).toDateString()));
    expect(fila("ig-6").plan_vence).toBe(fila("ig-6").beneficio_plazo_hasta);
  });
});

describe("cobros", () => {
  it("a quien ya tiene suscripción nunca le manda un pago nuevo: le manda «Tu plan»", async () => {
    await abrirConsola();
    tocar("Enlace de pago", within(seccion("No pasó el cobro")));
    expect(screen.getByText(/Un enlace de pago nuevo le cobraría dos veces/)).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Plan" })).toBeNull();
    tocar("Mandarlo");
    const correo = enlace("Abrir mi correo");
    expect(correo).toMatch(/^mailto:rut@ejemplo\.com/);
    expect(correo).toContain("app.worshipflowapp.com/?planes=1");
    expect(correo).not.toContain("/web/pagar");
  });

  it("tampoco al copiar el enlace, ni si paga bien o ya canceló y termina su mes", async () => {
    Object.assign(base.tablas.iglesias.find((i) => i.id === "ig-7"), { plan: "iglesia", pago_estado: "cancela_al_final", plan_vence: en(9) });
    await abrirConsola(); tocar("Iglesias");
    for (const nombre of ["Iglesia Cobro", "Iglesia Dormida", "Iglesia Viva"]) {
      copiado.mockClear();
      tocar(new RegExp(nombre)); tocar("Su plan"); tocar("Copiar");
      await waitFor(() => expect(copiado).toHaveBeenCalledWith("https://app.worshipflowapp.com/?planes=1"));
      tocar("Volver");
    }
  });

  it("a quien tiene un beneficio le manda ese beneficio, por WhatsApp si dejó su número", async () => {
    await abrirConsola();
    tocar("Enlace de pago", within(seccion("Se les vence el beneficio")));
    expect(screen.getByText("6 meses gratis, luego $9.99 al mes")).toBeTruthy();
    tocar("Copiar");
    await waitFor(() => expect(copiado).toHaveBeenCalledWith(expect.stringMatching(/\/web\/pagar\?.*iglesia=ig-3.*beneficio=1/)));
    tocar("Enlace de pago", within(seccion("Se les vence el beneficio"))); tocar("Mandarlo");
    expect(enlace("Abrir WhatsApp")).toMatch(/50255510003/);
  });

  it("a las demás les arma el plan que se elija", async () => {
    await abrirIglesia("Iglesia Dormida");
    tocar("Mandar enlace de pago"); tocar(/Crecimiento/); fireEvent.click(screen.getByRole("tab", { name: "Cada año" }));
    tocar("Copiar");
    await waitFor(() => expect(copiado).toHaveBeenCalledWith(expect.stringMatching(/plan=crecimiento&periodo=anual&iglesia=ig-7/)));
  });

  it("Suscripciones: quién paga, cuánto y cuándo", async () => {
    await abrirConsola();
    tocar("Suscripciones");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/1 suscripción activa/);
    expect(within(seccion("Pagan")).getByText(/Cobra el/)).toBeTruthy();
    expect(within(seccion("No pasó el cobro")).getByText("Falló hace 3 días")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Plan Gratis/ })); // "Cómo están" lleva a la lista ya filtrada
    expect(screen.getByRole("button", { name: /^Gratis/, pressed: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Iglesia Vencida/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Iglesia Viva/ })).toBeNull();
  });
});

describe("una iglesia", () => {
  it("se busca por nombre, persona, correo o teléfono", async () => {
    await abrirConsola(); tocar("Iglesias");
    for (const [q, cuantas] of [["ana ruiz", 1], ["55510003", 1], ["JUAN@", 1], ["iglesia", 7], ["zzz", 0]]) {
      fireEvent.change(screen.getByRole("searchbox"), { target: { value: q } });
      await waitFor(() => expect(screen.getByText(cuantas === 1 ? "1 iglesia" : `${cuantas} iglesias`, { selector: "[role=status]" })).toBeTruthy());
    }
    expect(screen.getByText("No encontré ninguna")).toBeTruthy();
  });

  it("muestra su plan, cómo la usan, su equipo por orden alfabético y sus primeros pasos", async () => {
    await abrirIglesia("Iglesia Viva");
    expect(within(seccion("Su suscripción")).getByText("$29.99 al mes")).toBeTruthy();
    const equipo = within(seccion("Equipo"));
    await equipo.findByText("Miembro, todavía no entra");
    expect(equipo.getAllByRole("button").map((b) => b.querySelector("b").textContent)).toEqual(["Ana Ruiz", "Beto Cruz", "Juan Peralta"]);
    expect(equipo.getAllByText("Administrador, la abrió ayer")).toHaveLength(2);
    tocar("Ver todos los números");
    expect(screen.getByText(/Culto dominical/)).toBeTruthy();
    tocar("Volver"); tocar(/Iglesia Dormida/);
    expect(await screen.findByText("Primeros pasos: 0 de 6")).toBeTruthy();
  });

  it("escribe a quien administra desde hace más tiempo, y si hay uno con WhatsApp, a ese", async () => {
    await abrirIglesia("Iglesia Viva");
    tocar("WhatsApp");
    expect(screen.getByRole("dialog").textContent).toMatch(/Ana Ruiz\+502 5551 0001/);
    fireEvent.change(screen.getByRole("textbox", { name: "Mensaje" }), { target: { value: "Hola Ana" } });
    expect(enlace("Abrir WhatsApp")).toMatch(/wa\.me\/50255510001\?text=Hola Ana$/);
  });

  it("cambia el plan con su nota, y deshacer regresa todo", async () => {
    await abrirIglesia("Iglesia Prueba");
    const antes = { ...fila("ig-4") };
    tocar(/Cambiar el plan/); fireEvent.click(screen.getByRole("radio", { name: /Ministerio/ })); tocar("Sin fecha");
    fireEvent.change(screen.getByLabelText(/Nota/), { target: { value: " Apoya la obra " } }); tocar("Poner plan Ministerio");
    await waitFor(() => expect(fila("ig-4")).toMatchObject({ plan: "ministerio", plan_vence: null, plan_nota: "Apoya la obra", en_prueba: false }));
    expect(await screen.findByText(/Nota del plan: Apoya la obra/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Deshacer" }));
    await waitFor(() => expect(fila("ig-4")).toEqual(antes));
  });

  it("guarda, borra y recupera notas", async () => {
    await abrirIglesia("Iglesia Viva");
    fireEvent.change(screen.getByLabelText("Escribir una nota"), { target: { value: "Quiere el plan anual" } }); tocar("Guardar");
    expect(await screen.findByText("Quiere el plan anual")).toBeTruthy();
    expect(base.tablas.consola_notas[0]).toMatchObject({ iglesia_id: "ig-1", texto: "Quiere el plan anual" });
    tocar("Borrar la nota"); await waitFor(() => expect(screen.queryByText("Quiere el plan anual")).toBeNull());
    tocar("Deshacer"); expect(await screen.findByText("Quiere el plan anual")).toBeTruthy();
  });

  it("tope del asistente: solo de 0 a 1000", async () => {
    await abrirIglesia("Iglesia Viva");
    dialogos.escribir = "5000"; tocar(/Tope del asistente/);
    expect(await screen.findByText("Escribe un número entre 0 y 1000.")).toBeTruthy();
    expect(base.cambios).toHaveLength(0);
    dialogos.escribir = "80"; tocar(/Tope del asistente/);
    await waitFor(() => expect(fila("ig-1").limite_asistente_diario).toBe(80));
    expect(screen.getByText("80 pedidos al día")).toBeTruthy();
  });

  it("pausar pregunta antes; reactivar no", async () => {
    await abrirIglesia("Iglesia Viva");
    dialogos.confirmar = false; tocar(/Pausar la iglesia/); await waitFor(() => expect(dialogos.preguntas).toHaveLength(1));
    expect(fila("ig-1").activa).toBe(true);
    dialogos.confirmar = true; tocar(/Pausar la iglesia/); await waitFor(() => expect(fila("ig-1").activa).toBe(false));
    tocar(/Volver a activar/); await waitFor(() => expect(fila("ig-1").activa).toBe(true));
    expect(dialogos.preguntas).toHaveLength(2);
  });

  it("cierra lo que quedó en vivo", async () => {
    await abrirIglesia("Iglesia Transmite");
    tocar(/Cerrar lo que quedó en vivo/);
    await waitFor(() => expect(base.tablas.sesiones_en_vivo[0].evento_id).toBeNull());
    await waitFor(() => expect(screen.queryByText(/Cerrar lo que quedó en vivo/)).toBeNull());
  });

  it("borrar: pide el nombre exacto, avisa si falla y al lograrlo la quita", async () => {
    await abrirIglesia("Iglesia Viva");
    tocar(/Borrar la iglesia/);
    expect(screen.getByText(/borrar la iglesia no detiene los cobros/)).toBeTruthy(); // paga con tarjeta
    const nombre = screen.getByLabelText(/Escribe el nombre completo/);
    fireEvent.change(nombre, { target: { value: "iglesia viva" } }); expect(boton("Borrar para siempre").disabled).toBe(true);
    fireEvent.change(nombre, { target: { value: "Iglesia Viva " } }); base.fallar = "eliminar-iglesia"; tocar("Borrar para siempre");
    expect(await screen.findByText("No se pudo. Intenta de nuevo.")).toBeTruthy();
    base.fallar = null; tocar("Borrar para siempre");
    expect(await screen.findByText("Se borró «Iglesia Viva» junto con 3 cuentas.")).toBeTruthy();
    expect(base.cambios.at(-1)).toEqual({ funcion: "eliminar-iglesia", iglesia_id: "ig-1", confirmacion: "Iglesia Viva" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: /Iglesia Viva/ })).toBeNull();
  });

  it("a una persona le pone contraseña o le corrige el correo", async () => {
    await abrirIglesia("Iglesia Viva");
    dialogos.escribir = "corta"; tocar(/Juan Peralta/); tocar(/contraseña nueva/);
    await waitFor(() => expect(screen.getByRole("button", { name: /Juan Peralta/ })).toBeTruthy());
    expect(base.cambios).toHaveLength(0);
    dialogos.escribir = "Alabanza2027"; tocar(/Juan Peralta/); tocar(/contraseña nueva/);
    await waitFor(() => expect(base.cambios).toEqual([{ funcion: "reiniciar-password", id: "juan", password: "Alabanza2027" }]));
    dialogos.escribir = "sin arroba"; tocar(/Juan Peralta/); tocar(/Corregir su correo/);
    expect(await screen.findByText("Ese correo no parece válido.")).toBeTruthy();
    dialogos.escribir = " Juan.Nuevo@Ejemplo.com "; tocar(/Juan Peralta/); tocar(/Corregir su correo/);
    await waitFor(() => expect(base.cambios.at(-1)).toEqual({ funcion: "cambiar-correo", id: "juan", email: "juan.nuevo@ejemplo.com" }));
    tocar(/Juan Peralta/); expect(screen.getByText("juan.nuevo@ejemplo.com")).toBeTruthy();
  });
});

describe("invitaciones y opiniones", () => {
  const abrirMas = async () => { await abrirConsola(); tocar("Más"); };

  it("muestra las que faltan por usar con su vencimiento; las vencidas sin usar no", async () => {
    await abrirMas();
    const caja = within(seccion("Invitar iglesias"));
    expect(caja.getByText("Sin usar, vence en 29 días")).toBeTruthy();
    expect(caja.getByText("Sin usar, vence en 2 días")).toBeTruthy();
    expect(caja.queryByText("Iglesia Olvidada")).toBeNull();
    tocar("Copiar el enlace de Iglesia Sion");
    await waitFor(() => expect(copiado).toHaveBeenCalledWith(expect.stringContaining("?crear-iglesia&codigo=0f0f0f0f0f0f")));
    tocar(/Ver las usadas/); expect(caja.queryByText("Iglesia Olvidada")).toBeNull();
  });

  it("crear una deja su enlace copiado", async () => {
    await abrirMas();
    fireEvent.change(screen.getByLabelText("¿Para quién es?"), { target: { value: "Iglesia del norte" } }); tocar("Crear");
    expect(await screen.findByText("Iglesia del norte")).toBeTruthy();
    expect(copiado).toHaveBeenCalledWith(expect.stringMatching(/\?crear-iglesia&codigo=[0-9a-f]{12}$/));
    expect(screen.getByLabelText("¿Para quién es?").value).toBe("");
  });

  it("las usadas se buscan por código, nota, iglesia o correo, y dicen quién la usó", async () => {
    await abrirMas(); tocar(/Ver las usadas/);
    const buscar = (value) => fireEvent.change(screen.getByLabelText("Buscar invitación"), { target: { value } });
    for (const q of ["9999", "encuentro", "iglesia viva", "juan@ejemplo"]) { buscar(q); expect(screen.getByRole("button", { name: /Iglesia Viva/ })).toBeTruthy(); expect(screen.queryByRole("button", { name: /Iglesia borrada/ })).toBeNull(); }
    buscar("8888"); expect(screen.getByRole("button", { name: /Iglesia borrada/ })).toBeTruthy();
    buscar(""); tocar(/Iglesia Viva/);
    const detalle = screen.getByRole("dialog").textContent;
    expect(detalle).toContain("ana@ejemplo.com, juan@ejemplo.com"); // solo quienes administran
    expect(detalle).not.toContain("beto@ejemplo.com");
    expect(detalle).toContain("Fundadora");
  });

  it("borrar una pregunta antes; si se cancela, no pasa nada", async () => {
    await abrirMas(); tocar(/Iglesia Sion Sin usar/);
    dialogos.confirmar = false; tocar("Borrar la invitación"); await waitFor(() => expect(dialogos.preguntas).toHaveLength(1));
    expect(base.cambios).toHaveLength(0);
    dialogos.confirmar = true; tocar("Borrar la invitación");
    await waitFor(() => expect(screen.queryByText("Iglesia Sion")).toBeNull());
    expect(base.cambios).toEqual([{ tabla: "codigos_invitacion", accion: "delete", datos: null, codigo: "0f0f0f0f0f0f" }]);
  });

  it("solo se puede aprobar la opinión de quien dio permiso", async () => {
    await abrirMas();
    const caja = within(seccion("Opiniones"));
    expect(caja.getAllByRole("button", { name: "Aprobar" })).toHaveLength(1);
    expect(caja.getByText("Para mejorar")).toBeTruthy();
    tocar("Aprobar", caja);
    await waitFor(() => expect(base.tablas.opiniones[0].estado).toBe("aprobada"));
    expect(caja.getByText("En la página web")).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Deshacer" }));
    await waitFor(() => expect(base.tablas.opiniones[0].estado).toBe("pendiente"));
  });
});

describe("abrir y salir", () => {
  it("sin internet lo dice y deja intentar de nuevo", async () => {
    const callar = vi.spyOn(console, "error").mockImplementation(() => {});
    base.fallar = "todo";
    render(<PlataformaAdmin onExit={() => {}} />);
    expect(await screen.findByText("No se pudieron traer las iglesias")).toBeTruthy();
    base.fallar = null; tocar("Intentar de nuevo");
    expect(await screen.findByText("Iglesia Cobro")).toBeTruthy();
    callar.mockRestore();
  });

  it("si solo faltan las opiniones o los teléfonos, lo demás se ve igual", async () => {
    base.fallar = "contactos_whatsapp";
    await abrirConsola();
    expect(screen.getByText("Iglesia Cobro")).toBeTruthy();
  });

  it("la flecha sale de la consola una sola vez, también desde otra pestaña", async () => {
    const onExit = vi.fn();
    await abrirConsola({ onExit });
    tocar("Suscripciones"); tocar("Salir de la consola");
    await waitFor(() => expect(onExit).toHaveBeenCalledTimes(1));
    await new Promise((s) => setTimeout(s, 60));
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});

describe("cupones de descuento", () => {
  const abrirCupones = async () => { await abrirConsola(); tocar("Más"); return within(await screen.findByRole("region", { name: "Cupones de descuento" })); };

  it("muestra los activos con su descuento, planes y uso; los que ya no sirven van aparte", async () => {
    const caja = await abrirCupones();
    expect(await caja.findByText("PAUTA25 · 25 %")).toBeTruthy();
    expect(caja.getByText(/Ministerio y Crecimiento · usado 7 de 50 veces · vence el/)).toBeTruthy();
    expect(caja.getByText(/Plan Iglesia \(mensual\) · usado 2 veces · sin fecha/)).toBeTruthy();
    expect(caja.queryByText(/VIEJO10/)).toBeNull();
    tocar("Copiar el código PAUTA25", caja);
    await waitFor(() => expect(copiado).toHaveBeenCalledWith("PAUTA25"));
    tocar(/Ver los que ya no sirven/, caja);
    expect(caja.getByText("VIEJO10 · 10 %")).toBeTruthy();
    expect(base.cambios).toEqual([]); // leer la lista no cambia nada
  });

  it("crear uno revisa los datos y lo manda a Paddle con lo elegido", async () => {
    const caja = await abrirCupones();
    await caja.findByText("PAUTA25 · 25 %");
    tocar("Nuevo cupón", caja);
    const ventana = within(screen.getByRole("dialog"));
    tocar("Crear cupón", ventana);
    expect(ventana.getByRole("alert").textContent).toMatch(/código/);
    expect(base.cambios).toEqual([]);
    fireEvent.change(ventana.getByLabelText("Código"), { target: { value: "pauta enero" } });
    expect(ventana.getByLabelText("Código").value).toBe("PAUTAENERO");
    fireEvent.change(ventana.getByLabelText("Porcentaje"), { target: { value: "30" } });
    tocar("Crecimiento", ventana);
    tocar("3 pagos", ventana); tocar("100", ventana);
    expect(ventana.getByText("30 % de descuento en los primeros 3 pagos")).toBeTruthy();
    tocar("Crear cupón", ventana);
    await waitFor(() => expect(base.cambios).toEqual([{ funcion: "paddle-cupones", accion: "crear", cupon: { codigo: "PAUTAENERO", tipo: "porcentaje", valor: 30, planes: ["iglesia", "crecimiento"], pagos: 3, usos: 100, vence: null, nota: "" } }]));
    expect(await caja.findByText("PAUTAENERO · 30 %")).toBeTruthy();
    expect(copiado).toHaveBeenCalledWith("PAUTAENERO");
  });

  it("desactivar pregunta antes; si se cancela, no pasa nada", async () => {
    const caja = await abrirCupones();
    tocar(/PAUTA25 · 25 %/, caja);
    expect(screen.getByRole("dialog").textContent).toContain("Usado 7 de 50 veces");
    dialogos.confirmar = false; tocar("Desactivar el cupón"); await waitFor(() => expect(dialogos.preguntas).toHaveLength(1));
    expect(base.cambios).toEqual([]);
    dialogos.confirmar = true; tocar("Desactivar el cupón");
    await waitFor(() => expect(base.cambios).toEqual([{ funcion: "paddle-cupones", accion: "desactivar", id: "dsc_2" }]));
    await waitFor(() => expect(caja.queryByText("PAUTA25 · 25 %")).toBeNull());
    tocar(/Ver los que ya no sirven/, caja); tocar(/PAUTA25/, caja); tocar("Volver a activarlo");
    await waitFor(() => expect(base.cambios.at(-1)).toEqual({ funcion: "paddle-cupones", accion: "activar", id: "dsc_2" }));
  });

  it("si Paddle no deja, lo dice y se puede reintentar", async () => {
    base.fallar = "paddle-cupones";
    const caja = await abrirCupones();
    expect(await caja.findByText(/no tiene permiso para descuentos/)).toBeTruthy();
    base.fallar = null; tocar(/Intentar de nuevo/, caja);
    expect(await caja.findByText("PAUTA25 · 25 %")).toBeTruthy();
  });

  it("el enlace de pago puede llevar un cupón que sirva para ese plan", async () => {
    await abrirIglesia("Iglesia Dormida");
    tocar("Mandar enlace de pago"); tocar(/Crecimiento/);
    tocar("Con cupón de descuento");
    const ventana = within(screen.getByRole("dialog"));
    expect(await ventana.findByRole("button", { name: "PAUTA25 · 25 %" })).toBeTruthy();
    expect(ventana.queryByRole("button", { name: /ESPECIAL3/ })).toBeNull(); // es solo para Iglesia
    tocar("PAUTA25 · 25 %", ventana);
    expect(ventana.getByText(/al mes, con 25 % de descuento solo en el primer pago/)).toBeTruthy();
    tocar("Copiar", ventana);
    await waitFor(() => expect(copiado).toHaveBeenCalledWith(expect.stringMatching(/plan=crecimiento&periodo=mensual&iglesia=ig-7&codigo=PAUTA25$/)));
  });
});
