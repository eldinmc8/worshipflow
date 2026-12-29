import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { levantarBaseDePrueba, actuarComo } from "./pgliteHarness.js";

// Migración 20261229000000_finanzas_dueno_y_lideres.sql (Eldin, 2026-12-29):
// 1) El dueño de Finanzas queda guardado (finanzas_config.dueno_id): otro admin ya no se vuelve "fundador" cambiando su
//    fecha de ingreso ni desactivando al pastor. Solo el dueño (o el super admin) lo pasa a otra persona.
// 2) El líder de un grupo con caja solo lo cambia quien ve Finanzas completas; un grupo sin caja, igual que antes.
describe("finanzas: dueño fijo y líderes de grupos con caja (RLS real)", () => {
  let db;
  const A = "11111111-1111-1111-1111-111111111111";
  const PASTOR = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"; // admin más antiguo: queda de dueño
  const ADMIN2 = "acacacac-acac-acac-acac-acacacacacac"; // otro admin (multimedia), sin acceso
  const TESORERO = "abababab-abab-abab-abab-abababababab"; // con acceso, no dueño
  const CON_CAJA = "c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1";
  const SIN_CAJA = "c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2";

  const uno = async (sql, params = []) => (await db.query(sql, params)).rows[0];
  const comoBase = () => db.query("reset role");

  beforeAll(async () => {
    db = await levantarBaseDePrueba();
    await db.exec(`
      insert into public.iglesias (id, nombre, slug) values ('${A}', 'Iglesia A', 'iglesia-a');
      insert into auth.users (id, email) values ('${PASTOR}', 'p@x.com'), ('${ADMIN2}', 'a2@x.com'), ('${TESORERO}', 't@x.com');
      insert into public.usuarios (id, email, nombre, rol, iglesia_id, created_at) values
        ('${PASTOR}', 'p@x.com', 'Pastor', 'admin', '${A}', now() - interval '30 days'),
        ('${ADMIN2}', 'a2@x.com', 'Admin Dos', 'admin', '${A}', now() - interval '5 days'),
        ('${TESORERO}', 't@x.com', 'Tesorero', 'miembro', '${A}', now() - interval '3 days');
      insert into public.ministerios (id, nombre, iglesia_id, lider_id) values
        ('${CON_CAJA}', 'Jóvenes', '${A}', '${PASTOR}'), ('${SIN_CAJA}', 'Ujieres', '${A}', null);
      insert into public.finanzas_config (iglesia_id, activo) values ('${A}', true);
      insert into public.finanzas_acceso (iglesia_id, usuario_id) values ('${A}', '${TESORERO}');
      insert into public.finanzas_cajas (iglesia_id, nombre, tipo, ministerio_id) values ('${A}', 'Caja Jóvenes', 'grupo', '${CON_CAJA}');
    `);
  });

  afterAll(async () => { await db.close(); });

  it("al prender Finanzas el dueño queda guardado: el fundador de ese momento", async () => {
    expect((await uno(`select dueno_id from public.finanzas_config where iglesia_id = $1`, [A])).dueno_id).toBe(PASTOR);
    await actuarComo(db, PASTOR);
    expect(await uno(`select * from public.finanzas_estado()`)).toMatchObject({ veo: true, doy_acceso: true, fundador: PASTOR });
  });

  it("otro admin no entra cambiando su fecha ni desactivando al pastor", async () => {
    await actuarComo(db, ADMIN2);
    expect((await uno(`select public.wf_veo_finanzas() as v`)).v).toBe(false);
    await db.query(`update public.usuarios set created_at = '2000-01-01' where id = $1`, [ADMIN2]);
    expect((await uno(`select public.wf_veo_finanzas() as v`)).v).toBe(false);
    await db.query(`update public.usuarios set estado = 'inactivo' where id = $1`, [PASTOR]);
    expect((await uno(`select public.wf_veo_finanzas() as v`)).v).toBe(false);
    expect((await db.query(`select id from public.finanzas_cajas`)).rows).toHaveLength(0);
    await comoBase();
    await db.query(`update public.usuarios set estado = 'activo', created_at = now() - interval '30 days' where id = $1`, [PASTOR]);
    await db.query(`update public.usuarios set created_at = now() - interval '5 days' where id = $1`, [ADMIN2]);
  });

  it("solo el dueño pasa Finanzas a otra persona", async () => {
    await actuarComo(db, ADMIN2);
    await expect(db.query(`select public.finanzas_cambiar_dueno($1)`, [ADMIN2])).rejects.toThrow(/permiso/);
    await actuarComo(db, TESORERO);
    await expect(db.query(`select public.finanzas_cambiar_dueno($1)`, [TESORERO])).rejects.toThrow(/permiso/);
    await actuarComo(db, PASTOR);
    await db.query(`select public.finanzas_cambiar_dueno($1)`, [TESORERO]);
    await comoBase();
    expect((await uno(`select dueno_id from public.finanzas_config where iglesia_id = $1`, [A])).dueno_id).toBe(TESORERO);
    await db.query(`update public.finanzas_config set dueno_id = $1 where iglesia_id = $2`, [PASTOR, A]);
  });

  it("un dueño vacío no lo llena el admin más antiguo al cambiar otra cosa", async () => {
    await comoBase();
    await db.query(`update public.finanzas_config set dueno_id = null where iglesia_id = $1`, [A]);
    await db.query(`update public.finanzas_config set moneda = 'Q' where iglesia_id = $1`, [A]);
    expect((await uno(`select dueno_id from public.finanzas_config where iglesia_id = $1`, [A])).dueno_id).toBeNull();
    await db.query(`update public.finanzas_config set dueno_id = $1 where iglesia_id = $2`, [PASTOR, A]);
  });

  it("el líder de un grupo con caja solo lo cambia quien maneja Finanzas", async () => {
    await actuarComo(db, ADMIN2);
    await expect(db.query(`update public.ministerios set lider_id = $1 where id = $2`, [ADMIN2, CON_CAJA])).rejects.toThrow(/tiene caja/);
    await db.query(`update public.ministerios set lider_id = $1 where id = $2`, [ADMIN2, SIN_CAJA]);
    expect((await uno(`select lider_id from public.ministerios where id = $1`, [SIN_CAJA])).lider_id).toBe(ADMIN2);
    await actuarComo(db, PASTOR);
    await db.query(`update public.ministerios set lider_id = $1 where id = $2`, [ADMIN2, CON_CAJA]);
    expect((await uno(`select lider_id from public.ministerios where id = $1`, [CON_CAJA])).lider_id).toBe(ADMIN2);
  });
});
