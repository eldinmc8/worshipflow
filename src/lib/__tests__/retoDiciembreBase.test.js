import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { levantarBaseDePrueba, actuarComo } from "./pgliteHarness.js";

// Migración 20261216000500_reto_diciembre.sql: quién puede entrar al reto, cómo se cuentan los pasos, que una
// transmisión cuente solo si se usó de verdad (cambios de diapositiva y minutos) y que al cumplir todo la iglesia
// quede con el beneficio 'reto_diciembre' (que la página de pago reconoce).
const IG = "11111111-1111-1111-1111-1111111111d1";
const IG_FASE = "11111111-1111-1111-1111-1111111111d2";
const IG_LISTA = "11111111-1111-1111-1111-1111111111d3";
const USUARIOS = [1, 2, 3, 4, 5].map((n) => `a7000000-0000-0000-0000-00000000000${n}`);
const ADMIN = USUARIOS[0];
const ADMIN_FASE = "a7000000-0000-0000-0000-000000000011";
const ADMIN_LISTA = "a7000000-0000-0000-0000-000000000012";
const ABIERTO = Date.now() < Date.parse("2027-01-01T12:00:00Z");

let db;
const sql = (q, p) => db.query(q, p);
const comoServidor = async () => {
  await db.query("reset role");
  await db.query("select set_config('test.uid', '', false)");
  await db.query("select set_config('test.role', 'service_role', false)");
};
const reto = async (uid) => {
  await actuarComo(db, uid);
  const r = (await sql("select public.reto_diciembre() as r")).rows[0].r;
  await comoServidor();
  return r;
};

beforeAll(async () => {
  db = await levantarBaseDePrueba();
  await comoServidor();
  await db.exec(`
    insert into public.iglesias (id, nombre, slug, plan, zona_horaria) values ('${IG}', 'Reto', 'reto-1', 'gratis', 'America/Guatemala');
    insert into public.iglesias (id, nombre, slug, plan, grupo_beneficio, beneficio_plazo_hasta) values
      ('${IG_FASE}', 'Fundadora', 'reto-2', 'gratis', 'fase_1', now() - interval '1 day'),
      ('${IG_LISTA}', 'Lista vencida', 'reto-3', 'gratis', 'lista_espera', now() - interval '1 day');
    insert into auth.users (id, email) values ${[...USUARIOS, ADMIN_FASE, ADMIN_LISTA].map((u, i) => `('${u}', 'r${i}@x.com')`).join(", ")};
    insert into public.usuarios (id, email, nombre, rol, iglesia_id) values
      ${USUARIOS.map((u, i) => `('${u}', 'r${i}@x.com', 'P${i}', '${i ? "miembro" : "admin"}', '${IG}')`).join(", ")},
      ('${ADMIN_FASE}', 'f@x.com', 'F', 'admin', '${IG_FASE}'), ('${ADMIN_LISTA}', 'l@x.com', 'L', 'admin', '${IG_LISTA}');
  `);
});
afterAll(async () => { await db?.close(); });

describe("reto de diciembre en la base", () => {
  it("las fundadoras no entran; la lista de espera vencida y las de Gratis sin grupo sí", async () => {
    expect((await reto(ADMIN_FASE)).elegible).toBe(false);
    expect((await reto(ADMIN_LISTA)).elegible).toBe(ABIERTO);
    const r = await reto(ADMIN);
    expect(r.elegible).toBe(ABIERTO);
    if (ABIERTO) expect(r).toMatchObject({ ganado: false, modo_musico: true, pasos: { canciones: 0, musicos: 0, grupos: 0, culto: false, vivo: false } });
  });

  it("registrar el Modo Músico cuenta una vez por persona", async () => {
    for (const u of USUARIOS) {
      await actuarComo(db, u);
      await sql("select public.registrar_modo_musico()");
      await sql("select public.registrar_modo_musico()");
    }
    await comoServidor();
    expect((await sql("select count(*)::int as n from public.uso_modo_musico where iglesia_id = $1", [IG])).rows[0].n).toBe(5);
  });

  it("los cambios de diapositiva en vivo se suman a la transmisión", async () => {
    const ev = (await sql(`insert into public.eventos (titulo, iglesia_id, fecha) values ('Prueba', $1, current_date) returning id`, [IG])).rows[0].id;
    await sql(`insert into public.sesiones_en_vivo (iglesia_id, evento_id, slide_actual) values ($1, $2, '{"slideId":"a"}')`, [IG, ev]);
    await sql(`update public.sesiones_en_vivo set slide_actual = '{"slideId":"b"}' where iglesia_id = $1`, [IG]);
    await sql(`update public.sesiones_en_vivo set slide_actual = '{"slideId":"b","video":{"t":3}}' where iglesia_id = $1`, [IG]);
    await sql(`update public.sesiones_en_vivo set slide_actual = '{"slideId":"c"}' where iglesia_id = $1`, [IG]);
    const t = (await sql("select cambios, ultima_actividad from public.transmisiones where evento_id = $1", [ev])).rows[0];
    expect(t.cambios).toBe(2);
    expect(t.ultima_actividad).not.toBeNull();
  });

  it.skipIf(!ABIERTO)("una transmisión corta no cuenta; un culto de verdad (un miércoles) sí, y gana el beneficio", async () => {
    await sql(`insert into public.canciones (titulo, iglesia_id) values ('Canción propia', $1)`, [IG]);
    await sql(`insert into public.ministerios (nombre, iglesia_id) values ('Alabanza', $1)`, [IG]);
    const ev = (await sql(`insert into public.eventos (titulo, iglesia_id, fecha) values ('Culto', $1, '2026-12-23') returning id`, [IG])).rows[0].id;
    for (let i = 0; i < 3; i++) await sql(`insert into public.items_servicio (evento_id, tipo, titulo, orden, iglesia_id) values ($1, 'cancion', $2, $3, $4)`, [ev, `C${i}`, i, IG]);
    // Iniciar y terminar: 10 minutos y 3 cambios.
    await sql(`insert into public.transmisiones (iglesia_id, evento_id, inicio, cambios, ultima_actividad) values ($1, $2, '2026-12-23 16:00+00', 3, '2026-12-23 16:10+00')`, [IG, ev]);
    let r = await reto(ADMIN);
    expect(r.pasos).toMatchObject({ canciones: 1, musicos: 5, grupos: 1, cantos_domingo: 3, culto: true, vivo: false, vivo_cambios: 3, vivo_minutos: 10 });
    expect(r.ganado).toBe(false);
    // El culto de verdad: 80 minutos y 40 cambios.
    await sql(`insert into public.transmisiones (iglesia_id, evento_id, inicio, cambios, ultima_actividad) values ($1, $2, '2026-12-23 16:30+00', 40, '2026-12-23 17:50+00')`, [IG, ev]);
    r = await reto(ADMIN);
    expect(r).toMatchObject({ ganado: true, activado: false, domingo: "2026-12-23", pasos: { vivo: true } });
    const ig = (await sql("select grupo_beneficio, beneficio_plazo_hasta from public.iglesias where id = $1", [IG])).rows[0];
    expect(ig.grupo_beneficio).toBe("reto_diciembre");
    await actuarComo(db, null);
    expect((await sql("select public.beneficio_para_pago($1) as g", [IG])).rows[0].g).toBe("reto_diciembre");
    await comoServidor();
  });

  it("el super admin ve la vista previa en su iglesia, pero nunca se le otorga", async () => {
    await sql("insert into public.super_admins (usuario_id) values ($1)", [ADMIN_FASE]);
    const r = await reto(ADMIN_FASE);
    expect(r).toMatchObject({ elegible: true, vista_previa: true, ganado: false });
    expect((await sql("select grupo_beneficio from public.iglesias where id = $1", [IG_FASE])).rows[0].grupo_beneficio).toBe("fase_1");
  });

  it("el admin sigue sin poder tocar el beneficio a mano", async () => {
    await actuarComo(db, ADMIN_LISTA);
    await expect(sql("update public.iglesias set grupo_beneficio = 'reto_diciembre' where id = $1", [IG_LISTA])).rejects.toThrow();
    await comoServidor();
  });
});
