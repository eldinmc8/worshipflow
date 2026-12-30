import { describe, it, expect } from "vitest";
import {
  DIA, ENLACE_TU_PLAN, FILTROS, alMes, alargar, cobrosPorMes, detalleEstado, diasPara, enlaceDeCobro, estadoSuscripcion, fasesBeneficio, filtrar, filtroDe,
  mensajeDeCobro, mensajeSugerido, mensajesPara, pendientes, precioDelEnlace, precioEn, puedeProrroga, queAlargar, razon, resumenSuscripcion, sinAtendidos, tieneSuscripcion, uso,
} from "../consolaIglesias.js";

// Todo en hora local, para que dé igual en cualquier zona horaria. Hoy = 28 de diciembre de 2026, 10 a. m.
const AHORA = new Date(2026, 11, 28, 10, 0).getTime();
const en = (d) => new Date(AHORA + d * DIA).toISOString();
const hace = (d) => en(-d);
const fecha = (a, m, d, h = 10) => new Date(a, m - 1, d, h).toISOString();
const ig = (o) => ({ id: "11111111-1111-4111-8111-111111111111", nombre: "Iglesia de Prueba", activa: true, creada: hace(60), plan: "gratis", plan_periodo: "mensual", plan_vence: null, en_prueba: false, pago_estado: null, usuarios: 4, ultimo_ingreso: hace(1), ultima_transmision: hace(2), transmisiones_30d: 3, canciones_propias: 10, uso_real: true, ...o });
const estado = (o) => estadoSuscripcion(ig(o), AHORA);
const fundadora = { plan: "iglesia", grupo_beneficio: "fase_1", beneficio_plazo_hasta: en(1), plan_vence: en(1) };

describe("en qué va la suscripción de una iglesia", () => {
  it("con tarjeta: paga, en meses gratis, canceló o no pasó el cobro", () => {
    expect(estado({ plan: "iglesia", pago_estado: "active", plan_vence: en(20) })).toBe("paga");
    // Paddle marca los meses gratis como "en prueba": no es la prueba de 14 días.
    expect(estado({ plan: "iglesia", pago_estado: "trialing", en_prueba: true, plan_vence: en(20) })).toBe("meses");
    expect(estado({ plan: "iglesia", pago_estado: "cancela_al_final", plan_vence: en(9) })).toBe("seva");
    expect(estado({ plan: "iglesia", pago_estado: "cancela_al_final", plan_vence: hace(1) })).toBe("gratis");
    expect(estado({ plan: "iglesia", pago_estado: "past_due", pago_evento_en: hace(2), plan_vence: en(5) })).toBe("fallo");
    expect(estado({ plan: "iglesia", pago_estado: "past_due", pago_evento_en: hace(2), plan_vence: hace(2) })).toBe("fallo");
  });

  it("sin tarjeta: prueba, beneficio sin activar, activado a mano o gratis", () => {
    expect(estado({ plan: "iglesia", en_prueba: true, plan_vence: en(3) })).toBe("prueba");
    expect(estado({ plan: "iglesia", en_prueba: true, plan_vence: hace(3) })).toBe("gratis");
    expect(estado(fundadora)).toBe("beneficio");
    expect(estado({ ...fundadora, beneficio_plazo_hasta: hace(1), plan_vence: hace(1) })).toBe("gratis"); // ya venció
    expect(estado({ plan: "iglesia" })).toBe("mano");
    expect(estado({ plan: "ministerio", plan_vence: en(100) })).toBe("mano");
    expect(estado({})).toBe("gratis");
    expect(estado({ plan: "iglesia", pago_estado: "canceled", plan_vence: hace(4) })).toBe("gratis");
    expect(estado({ plan: "iglesia", pago_estado: "active", activa: false })).toBe("pausada");
  });

  it("si Eldin le puso un plan a mano, ya no sale como cobro fallido ni como cancelada", () => {
    expect(estado({ plan: "ministerio", pago_estado: "past_due", pago_evento_en: hace(5), plan_vence: null })).toBe("mano");
    expect(estado({ plan: "ministerio", pago_estado: "past_due", pago_evento_en: hace(5), plan_vence: en(360) })).toBe("mano");
    expect(estado({ plan: "iglesia", pago_estado: "canceled", plan_vence: null })).toBe("mano");
    expect(estado({ plan: "iglesia", pago_estado: "cancela_al_final", plan_vence: null })).toBe("mano");
  });

  it("dice lo principal en palabras de siempre", () => {
    const cobro = fecha(2027, 1, 5);
    const paga = ig({ plan: "iglesia", pago_estado: "active", plan_vence: new Date(new Date(cobro).getTime() + 3 * DIA).toISOString() });
    expect(resumenSuscripcion(paga, AHORA)).toEqual(["$29.99 al mes", "Próximo cobro: martes, 5 de enero, en 8 días"]);
    expect(detalleEstado(paga, AHORA)).toBe("Paga $29.99 al mes");
    // Canceló: termina el día del cobro que ya no se hará, no 3 días después (la gracia).
    expect(resumenSuscripcion({ ...paga, pago_estado: "cancela_al_final" }, AHORA)).toEqual(["Termina en 8 días", "Canceló. El 5 de enero pasa a Gratis"]);
    expect(resumenSuscripcion(ig({ plan: "iglesia", en_prueba: true, plan_vence: en(1) }), AHORA)[0]).toBe("Su prueba termina mañana");
    expect(resumenSuscripcion(ig({ ...fundadora, beneficio_plazo_hasta: hace(1), plan_vence: hace(1) }), AHORA)).toEqual(["Plan Gratis", "Tenía 6 meses gratis y venció el 27 de diciembre sin activarlo"]);
    expect(resumenSuscripcion(ig({ plan: "iglesia", pago_estado: "active", plan_vence: hace(4) }), AHORA)[1]).toMatch(/^Debía cobrarse el 21 de diciembre\. Revísala en Paddle$/);
    expect(detalleEstado(ig({ plan: "iglesia", en_prueba: true, plan_vence: en(4) }), AHORA)).toBe("En prueba · quedan 4 días");
  });
});

describe("cuánto entra y qué cobros vienen", () => {
  const conPrecio = { plan: "iglesia", grupo_beneficio: "lista_espera", beneficio_activado_en: hace(35), beneficio_gratis_hasta: hace(5), beneficio_precio_hasta: fecha(2027, 3, 20) };

  it("cobra el precio especial solo mientras dura, y para siempre si es fundadora", () => {
    const r = ig({ ...conPrecio, pago_estado: "active" });
    expect(precioEn(r, AHORA)).toBe(9.99);
    expect(precioEn(r, new Date(2027, 1, 20).getTime())).toBe(9.99);
    // El cobro del mismo día en que se acaba el precio ya es normal, aunque la hora no coincida.
    expect(precioEn(r, new Date(2027, 2, 20, 9).getTime())).toBe(29.99);
    expect(precioEn(ig({ plan: "iglesia", grupo_beneficio: "fase_1", beneficio_activado_en: hace(10) }), en(4000))).toBe(9.99);
    expect(precioEn(ig({ plan: "iglesia", plan_periodo: "anual" }), AHORA)).toBe(299.99);
    // Con el beneficio sin activar no hay precio especial.
    expect(precioEn(ig({ plan: "ministerio", grupo_beneficio: "fase_1" }), AHORA)).toBe(9.99);
    expect(precioEn(ig({ plan: "crecimiento", grupo_beneficio: "fase_1" }), AHORA)).toBe(19.99);
  });

  it("al mes solo cuentan las que ya pagan; un pago anual se reparte en 12", () => {
    const lista = [
      ig({ plan: "iglesia", pago_estado: "active", plan_vence: en(9) }),
      ig({ plan: "ministerio", plan_periodo: "anual", pago_estado: "active", plan_vence: en(200) }),
      ig({ plan: "iglesia", pago_estado: "trialing", plan_vence: en(9) }),
      ig({ plan: "iglesia" }),
    ];
    expect(alMes(lista, AHORA)).toBeCloseTo(29.99 + 99.99 / 12, 5);
  });

  it("reparte los cobros por mes: el 31 cae en el último día de los meses cortos", () => {
    const cobro = fecha(2027, 1, 31);
    const [dic, ene, feb, mar] = cobrosPorMes([ig({ plan: "iglesia", pago_estado: "active", plan_vence: new Date(new Date(cobro).getTime() + 3 * DIA).toISOString() })], 4, AHORA);
    expect(dic.cobros).toHaveLength(0);
    expect(ene.cobros.map((c) => c.fecha.getDate())).toEqual([31]);
    expect(feb.cobros.map((c) => c.fecha.getDate())).toEqual([28]);
    expect(mar.cobros.map((c) => c.fecha.getDate())).toEqual([31]);
    expect(ene.ya).toBeCloseTo(29.99, 5);
  });

  it("separa las que ya pagan de las que salen de sus meses gratis, y sube el precio cuando toca", () => {
    const cobro = fecha(2027, 1, 20);
    const vence = new Date(new Date(cobro).getTime() + 3 * DIA).toISOString();
    const meses = cobrosPorMes([ig({ ...conPrecio, pago_estado: "trialing", beneficio_gratis_hasta: cobro, plan_vence: vence })], 6, AHORA);
    expect(meses.map((m) => m.ya)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(meses.map((m) => Number(m.nuevas.toFixed(2)))).toEqual([0, 9.99, 9.99, 29.99, 29.99, 29.99]);
    // Un pago anual sale una sola vez, y quien canceló no sale.
    const anual = cobrosPorMes([ig({ plan: "iglesia", plan_periodo: "anual", pago_estado: "active", plan_vence: vence }), ig({ plan: "iglesia", pago_estado: "cancela_al_final", plan_vence: vence })], 6, AHORA);
    expect(anual.map((m) => m.cobros.length)).toEqual([0, 1, 0, 0, 0, 0]);
    expect(anual[1].ya).toBe(299.99);
  });

  it("dice en qué parte de su beneficio va", () => {
    const fases = fasesBeneficio(ig({ ...conPrecio, pago_estado: "active", plan_vence: en(20) }), AHORA);
    expect(fases.map((f) => f.titulo)).toEqual(["Gratis", "$9.99 al mes", "$29.99 al mes"]);
    expect(fases.map((f) => f.actual)).toEqual([false, true, false]);
    expect(fases[0].hecha).toBe(true);
    const fundadoraActiva = fasesBeneficio(ig({ plan: "iglesia", pago_estado: "trialing", grupo_beneficio: "fase_1", beneficio_activado_en: hace(10), beneficio_gratis_hasta: en(170), plan_vence: en(173) }), AHORA);
    expect(fundadoraActiva.map((f) => [f.titulo, f.actual])).toEqual([["Gratis", true], ["$9.99 al mes", false]]);
    expect(fundadoraActiva[1].detalle).toBe("para siempre");
    // Reto de diciembre: sin meses gratis.
    expect(fasesBeneficio(ig({ plan: "iglesia", pago_estado: "active", grupo_beneficio: "reto_diciembre", beneficio_activado_en: hace(1), beneficio_gratis_hasta: hace(1), beneficio_precio_hasta: en(89), plan_vence: en(33) }), AHORA)).toHaveLength(2);
    expect(fasesBeneficio(ig(fundadora), AHORA)).toEqual([]);
  });
});

describe("Hoy: a quién hay que atender", () => {
  const con = (id, o) => ig({ id, nombre: id, ...o });
  const grupos = (lista, opiniones) => pendientes(lista, opiniones, AHORA).map((g) => [g.id, g.items.map((it) => it.r?.id ?? it.o.id)]);

  it("agrupa lo que corre prisa y deja fuera lo que ya venció", () => {
    expect(grupos([
      con("fallo", { plan: "iglesia", pago_estado: "past_due", pago_evento_en: hace(1), plan_vence: en(6) }),
      con("vence", fundadora),
      con("ya-vencio", { ...fundadora, beneficio_plazo_hasta: hace(1), plan_vence: hace(1) }), // sin prórroga: no se nombra
      con("con-tiempo", { ...fundadora, beneficio_plazo_hasta: en(20), plan_vence: en(20) }),
      con("prueba", { plan: "iglesia", en_prueba: true, plan_vence: en(2) }),
      con("prueba-larga", { plan: "iglesia", en_prueba: true, plan_vence: en(10) }),
      con("se-va", { plan: "iglesia", pago_estado: "cancela_al_final", plan_vence: en(9) }),
      con("fria", { plan: "iglesia", pago_estado: "active", plan_vence: en(9), ultimo_ingreso: hace(20), ultima_transmision: hace(25) }),
      con("nueva", { plan: "iglesia", en_prueba: true, plan_vence: en(11), creada: hace(3), ultima_transmision: null }),
      con("gratis", {}),
    ], [{ id: "op1", estado: "pendiente", permite_publicar: true, iglesia_id: "fria" }, { id: "op2", estado: "pendiente", permite_publicar: false }, { id: "op3", estado: "aprobada", permite_publicar: true }])).toEqual([
      ["fallo", ["fallo"]], ["beneficio", ["vence"]], ["prueba", ["prueba"]], ["seva", ["se-va"]], ["fria", ["fria"]], ["nueva", ["nueva"]], ["opinion", ["fria"]],
    ]);
  });

  it("sin el dato de uso real no acusa a nadie de haberla dejado", () => {
    expect(grupos([con("a", { plan: "iglesia", pago_estado: "active", plan_vence: en(9), ultimo_ingreso: hace(20), ultima_transmision: null, uso_real: false })])).toEqual([]);
  });

  it("lo que vence antes va primero", () => {
    expect(grupos([con("b", { plan: "iglesia", en_prueba: true, plan_vence: en(3) }), con("c", { plan: "iglesia", en_prueba: true, plan_vence: en(1) }), con("a", { plan: "iglesia", en_prueba: true, plan_vence: en(3) })])).toEqual([["prueba", ["c", "a", "b"]]]);
  });

  it("lo marcado Listo no vuelve a salir, a menos que pasen 21 días o cambie la fecha", () => {
    const lista = [con("a", { plan: "iglesia", en_prueba: true, plan_vence: en(2) })];
    const g = pendientes(lista, [], AHORA);
    const hecho = { [g[0].items[0].clave]: AHORA };
    expect(sinAtendidos(g, {}, AHORA)).toHaveLength(1);
    expect(sinAtendidos(g, hecho, AHORA + DIA)).toEqual([]);
    expect(sinAtendidos(g, hecho, AHORA + 22 * DIA)).toHaveLength(1);
    const conMasDias = pendientes([{ ...lista[0], plan_vence: en(16) }], [], AHORA + 14 * DIA);
    expect(sinAtendidos(conMasDias, hecho, AHORA + 14 * DIA)).toHaveLength(1);
  });

  it("explica cada caso sin inventar", () => {
    expect(razon("fallo", con("a", { plan: "gratis", pago_estado: "past_due", pago_evento_en: hace(1), plan_vence: hace(1) }), AHORA)).toEqual(["Falló ayer", "Ya quedó en Gratis"]);
    expect(razon("seva", con("a", { plan: "iglesia", pago_estado: "cancela_al_final", en_prueba: true, plan_vence: en(9) }), AHORA)[1]).toBe("Canceló en sus meses gratis"); // nunca pagó
    expect(razon("prueba", con("a", { plan: "iglesia", en_prueba: true, plan_vence: en(1), transmisiones_30d: 0 }), AHORA)).toEqual(["Termina mañana", "No ha proyectado"]);
    expect(razon("beneficio", con("a", { ...fundadora, beneficio_plazo_hasta: new Date(2026, 11, 28, 23, 59, 59).toISOString() }), AHORA)[1]).toMatch(/^Vence hoy a las 11:59/);
  });
});

describe("enlaces y mensajes", () => {
  it("a quien ya tiene suscripción nunca se le manda un pago nuevo (sería una segunda)", () => {
    for (const pago_estado of ["active", "trialing", "cancela_al_final", "past_due"]) {
      const r = ig({ plan: "iglesia", pago_estado, pago_evento_en: hace(1), plan_vence: en(5) });
      expect(tieneSuscripcion(r, AHORA)).toBe(true);
      expect(enlaceDeCobro(r, {}, AHORA)).toBe(ENLACE_TU_PLAN);
      expect(mensajeDeCobro("Ana", r, {}, AHORA)).toContain(ENLACE_TU_PLAN);
      expect(precioDelEnlace(r, {}, AHORA)).toBe("");
    }
    // Ya en Gratis porque el cobro falló: Paddle la conserva, así que también.
    expect(enlaceDeCobro(ig({ plan: "iglesia", pago_estado: "past_due", pago_evento_en: hace(9), plan_vence: hace(9) }), {}, AHORA)).toBe(ENLACE_TU_PLAN);
    expect(tieneSuscripcion(ig({ plan: "iglesia", pago_estado: "canceled", plan_vence: hace(9) }), AHORA)).toBe(false);
  });

  it("con beneficio guardado, el enlace lo activa y dice lo que de verdad va a pagar", () => {
    const r = ig(fundadora);
    expect(enlaceDeCobro(r, { plan: "ministerio", anual: true }, AHORA)).toMatch(/plan=iglesia&periodo=mensual&iglesia=11111111-.*&beneficio=1$/);
    expect(precioDelEnlace(r, {}, AHORA)).toBe("6 meses gratis, luego $9.99 al mes");
    expect(precioDelEnlace(ig({ grupo_beneficio: "fase_2", beneficio_plazo_hasta: en(9) }), {}, AHORA)).toBe("3 meses gratis, 6 meses a $9.99 al mes y luego $29.99 al mes");
    expect(precioDelEnlace(ig({ grupo_beneficio: "reto_diciembre", beneficio_plazo_hasta: en(9) }), {}, AHORA)).toBe("$9.99 al mes por 3 meses, luego $29.99 al mes");
  });

  it("sin nada de eso, el pago del plan elegido, sin el correo de nadie", () => {
    const enlace = enlaceDeCobro(ig({}), { plan: "ministerio", anual: true }, AHORA);
    expect(enlace).toBe("https://worshipflowapp.com/web/pagar?plan=ministerio&periodo=anual&iglesia=11111111-1111-4111-8111-111111111111");
    expect(mensajeDeCobro("Ana", ig({}), { plan: "ministerio", anual: true }, AHORA)).toContain('plan Ministerio de "Iglesia de Prueba" ($99.99 al año)');
  });

  it("propone el mensaje que toca y esconde los que no aplican", () => {
    expect(mensajeSugerido(ig({ plan: "iglesia", pago_estado: "past_due", pago_evento_en: hace(1), plan_vence: en(5) }), AHORA)).toBe("fallo");
    expect(mensajeSugerido(ig({ plan: "iglesia", en_prueba: true, plan_vence: en(2) }), AHORA)).toBe("prueba");
    expect(mensajeSugerido(ig({ plan: "iglesia", en_prueba: true, plan_vence: en(9), creada: hace(5), ultima_transmision: null }), AHORA)).toBe("ayuda");
    expect(mensajeSugerido(ig({ ultimo_ingreso: hace(30), ultima_transmision: hace(30) }), AHORA)).toBe("fria");
    expect(mensajeSugerido(ig({}), AHORA)).toBe("saludo");
    const ids = mensajesPara(ig({ plan: "iglesia", en_prueba: true, plan_vence: en(2) }), AHORA).map((m) => m.id);
    expect(ids[0]).toBe("prueba");
    expect(ids).not.toContain("fallo");
    expect(ids).not.toContain("beneficio");
  });

  it("ningún mensaje sale con datos en blanco", () => {
    for (const r of [ig({}), ig(fundadora), ig({ plan: "iglesia", en_prueba: true, plan_vence: en(2) }), ig({ plan: "iglesia", pago_estado: "past_due", pago_evento_en: hace(1), plan_vence: en(5) })]) {
      for (const m of mensajesPara(r, AHORA)) for (const n of ["Ana", ""]) expect(m.texto(n, r)).not.toMatch(/undefined|null|NaN|Hola ,/);
    }
  });
});

describe("dar más días", () => {
  const hastaElFinal = (t) => { const d = new Date(t); d.setHours(23, 59, 59, 0); return d.toISOString(); };

  it("la prueba se alarga desde donde iba; si ya terminó, desde hoy", () => {
    const enPrueba = ig({ plan: "iglesia", en_prueba: true, plan_vence: en(3) });
    expect(alargar(enPrueba, 7, {}, AHORA)).toEqual({ hasta: hastaElFinal(en(10)), cambios: { plan: "iglesia", en_prueba: true, plan_vence: hastaElFinal(en(10)) } });
    expect(alargar(ig({ plan: "gratis", plan_vence: hace(20) }), 7, {}, AHORA).cambios).toEqual({ plan: "iglesia", en_prueba: true, plan_vence: hastaElFinal(en(7)) });
    // Un cobro fallido o un plan puesto a mano conservan su plan: solo se mueve la fecha.
    expect(alargar(ig({ plan: "ministerio", pago_estado: "past_due", pago_evento_en: hace(1), plan_vence: en(6) }), 7, {}, AHORA).cambios).toEqual({ plan_vence: hastaElFinal(en(13)) });
    expect(alargar(ig({ plan: "crecimiento", plan_vence: en(30) }), 7, {}, AHORA).cambios).toEqual({ plan_vence: hastaElFinal(en(37)) });
    // Le falló el cobro y ya quedó en Gratis: mover solo la fecha no le devolvería nada.
    expect(alargar(ig({ plan: "gratis", pago_estado: "past_due", pago_evento_en: hace(1), plan_vence: null }), 7, {}, AHORA).cambios).toEqual({ plan: "iglesia", plan_vence: hastaElFinal(en(7)) });
  });

  it("no se ofrece cuando Paddle lleva la cuenta o el plan no tiene fin", () => {
    for (const pago_estado of ["active", "trialing", "cancela_al_final"]) expect(queAlargar(ig({ plan: "iglesia", pago_estado, plan_vence: en(9) }), AHORA)).toBeNull();
    expect(queAlargar(ig({ plan: "iglesia" }), AHORA)).toBeNull();
    expect(queAlargar(ig(fundadora), AHORA)).toBeNull(); // eso es una prórroga
    expect(queAlargar(ig({}), AHORA)).toBe("prueba");
  });

  it("la prórroga abre otra vez el plazo; el plan solo si iba junto con él", () => {
    const vencida = ig({ ...fundadora, beneficio_plazo_hasta: hace(1), plan_vence: hace(1) });
    expect(puedeProrroga(vencida, AHORA)).toBe(true);
    expect(alargar(vencida, 7, { prorroga: true }, AHORA).cambios).toEqual({ beneficio_plazo_hasta: hastaElFinal(en(7)), plan_vence: hastaElFinal(en(7)) });
    const espera = ig({ grupo_beneficio: "lista_espera", beneficio_plazo_hasta: hace(5) });
    expect(alargar(espera, 7, { prorroga: true }, AHORA).cambios).toEqual({ beneficio_plazo_hasta: hastaElFinal(en(7)) });
    // Su prueba terminó aparte: la prórroga no se la regala otra vez.
    expect(alargar(ig({ plan: "iglesia", en_prueba: true, plan_vence: hace(5), grupo_beneficio: "lista_espera", beneficio_plazo_hasta: hace(5) }), 7, { prorroga: true }, AHORA).cambios).toEqual({ beneficio_plazo_hasta: hastaElFinal(en(7)) });
    expect(puedeProrroga(ig({ plan: "iglesia", pago_estado: "active", grupo_beneficio: "fase_1", beneficio_activado_en: hace(9) }), AHORA)).toBe(false);
    expect(puedeProrroga(ig({}), AHORA)).toBe(false);
  });
});

describe("la lista de iglesias", () => {
  const lista = [
    ig({ id: "1", nombre: "Templo Ávila", creada: hace(5), ultimo_ingreso: hace(9), ultima_transmision: null, buscar: "templo avila rosa diaz rosa@ejemplo.com" }),
    ig({ id: "2", nombre: "Altar Norte", creada: hace(50), ultimo_ingreso: hace(1), plan: "iglesia", pago_estado: "active", plan_vence: en(5), buscar: "altar norte luis perez luis@ejemplo.com" }),
    ig({ id: "3", nombre: "Ébano", creada: hace(20), ultimo_ingreso: hace(3), ultima_transmision: null, en_vivo: { titulo: "Culto" }, buscar: "ebano ana solis ana@ejemplo.com" }),
  ];
  const ids = (o) => filtrar(lista, o).map((r) => r.id);

  it("ordena de la A a la Z sin que las tildes se vayan al final, por uso o por más nuevas", () => {
    expect(ids({})).toEqual(["2", "3", "1"]);
    expect(ids({ orden: "uso" })).toEqual(["2", "3", "1"]);
    expect(ids({ orden: "nuevas" })).toEqual(["1", "3", "2"]);
  });

  it("busca por iglesia, persona o correo, sin tildes y en cualquier orden", () => {
    expect(ids({ busqueda: "avila" })).toEqual(["1"]);
    expect(ids({ busqueda: "Pérez Luis" })).toEqual(["2"]);
    expect(ids({ busqueda: "ana@" })).toEqual(["3"]);
    expect(ids({ busqueda: "nadie" })).toEqual([]);
  });

  it("filtra por cómo está cada una, también desde las barras de Suscripciones", () => {
    expect(ids({ filtro: "activas" })).toEqual(["2"]);
    expect(ids({ filtro: "vivo" })).toEqual(["3"]);
    expect(FILTROS.some((f) => f.id === "mano")).toBe(false);
    expect(filtroDe("mano").nombre).toBe("Activado a mano");
    expect(filtroDe("algo-raro").id).toBe("todas");
  });

  it("dice cómo la usan", () => {
    expect(uso(lista[2], AHORA)).toBe("En vivo: Culto");
    expect(uso(ig({ usuarios: 1, ultima_transmision: null }), AHORA)).toBe("No ha proyectado · 1 persona");
    expect(uso(ig({ ultimo_ingreso: hace(30), ultima_transmision: null }), AHORA)).toBe("Nadie la usa desde hace 4 semanas");
    expect(uso(ig({ ultimo_ingreso: null, ultima_transmision: null }), AHORA)).toBe("Nadie ha entrado todavía");
  });

  it("cuenta los días como la gente: lo que vence mañana en la noche es mañana", () => {
    expect(diasPara(new Date(2026, 11, 29, 23, 59).toISOString(), AHORA)).toBe(1);
    expect(diasPara(new Date(2026, 11, 28, 23, 59).toISOString(), AHORA)).toBe(0);
    expect(diasPara(hace(3), AHORA)).toBe(0);
  });
});
