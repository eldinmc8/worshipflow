import { describe, expect, it, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { levantarBaseDePrueba, actuarComo } from "./pgliteHarness.js";

// Prueba la migración 20261225000000_pastor_revisa_bosquejos.sql: el rol Pastor, mandar el bosquejo a revisar,
// devolverlo con comentarios o aprobarlo, y quién ve cada revisión. Pedido de Eldin (2026-12-25): en su iglesia los
// colaboradores que predican mandan su mensaje al pastor y él se los devuelve con comentarios y correcciones.
const IG = "11111111-1111-1111-1111-111111111111";
const IG2 = "22222222-2222-2222-2222-222222222222";
const U = {
  admin: "a2000000-0000-0000-0000-000000000001",
  pastor: "a2000000-0000-0000-0000-000000000002",
  pedro: "a2000000-0000-0000-0000-000000000003", // miembro, predica en E1
  carlos: "a2000000-0000-0000-0000-000000000004", // miembro sin nada
  anciano: "a2000000-0000-0000-0000-000000000005", // rol propio con "revisar_bosquejos"
  super: "a2000000-0000-0000-0000-000000000006", // Supervisor de fábrica: no revisa
  otro: "a2000000-0000-0000-0000-000000000007", // pastor de OTRA iglesia
  inactivo: "a2000000-0000-0000-0000-000000000008", // pastor dado de baja
};
const ROL_ANCIANO = "b2000000-0000-0000-0000-000000000001";
const E1 = "d2000000-0000-0000-0000-000000000001";
const PRED = "e2000000-0000-0000-0000-000000000001";
const PRED_SIN = "e2000000-0000-0000-0000-000000000002"; // Predicación sin bosquejo

let db;
const como = (u) => actuarComo(db, U[u]);
const sql = (q, p) => db.query(q, p);
const comoServicio = async () => { await db.query("reset role"); await db.query("select set_config('test.uid', '', false)"); await db.query("select set_config('test.role', 'service_role', false)"); };

beforeAll(async () => {
  db = await levantarBaseDePrueba();
  const usuarios = [[U.admin, "admin", IG], [U.pastor, "pastor", IG], [U.pedro, "miembro", IG], [U.carlos, "miembro", IG], [U.anciano, "miembro", IG], [U.super, "supervisor", IG], [U.otro, "pastor", IG2], [U.inactivo, "pastor", IG]];
  await db.exec(`
    insert into public.iglesias (id, nombre, slug) values ('${IG}', 'Iglesia', 'iglesia'), ('${IG2}', 'Otra', 'otra');
    insert into auth.users (id, email) values ${usuarios.map(([id]) => `('${id}', '${id}@x.com')`).join(",")};
    insert into public.roles_app (id, nombre, permisos, iglesia_id) values ('${ROL_ANCIANO}', 'Anciano', '{"revisar_bosquejos": true}'::jsonb, '${IG}');
    insert into public.usuarios (id, email, nombre, rol, iglesia_id) values ${usuarios.map(([id, rol, ig]) => `('${id}', '${id}@x.com', 'Nombre ${id.slice(-1)}', '${rol}', '${ig}')`).join(",")};
    update public.usuarios set rol_id = '${ROL_ANCIANO}' where id = '${U.anciano}';
    update public.usuarios set estado = 'inactivo' where id = '${U.inactivo}';
    insert into public.eventos (id, titulo, fecha, iglesia_id) values ('${E1}', 'Domingo', '2026-12-27', '${IG}');
    insert into public.items_servicio (id, evento_id, orden, tipo, titulo, iglesia_id) values
      ('${PRED}', '${E1}', 0, 'bloque', 'Predicación', '${IG}'),
      ('${PRED_SIN}', '${E1}', 1, 'bloque', 'Mensaje de la tarde', '${IG}');
    insert into public.miembros_rol (item_servicio_id, nombre, usuario_id, estado, iglesia_id) values
      ('${PRED}', 'Pedro', '${U.pedro}', 'confirmado', '${IG}');
    insert into public.bosquejos (item_servicio_id, evento_id, iglesia_id, titulo, puntos) values
      ('${PRED}', '${E1}', '${IG}', 'La gracia que transforma', '[{"id": "p1", "titulo": "La gracia nos encuentra", "nota": "", "versiculos": []}]'::jsonb);
  `);
});
afterAll(async () => { await db?.close(); });

describe("el rol Pastor", () => {
  it("se puede dar el rol Pastor (y sigue sin aceptar roles inventados)", async () => {
    await comoServicio();
    await expect(sql(`update public.usuarios set rol = 'pastor' where id = $1`, [U.carlos])).resolves.toBeTruthy();
    await expect(sql(`update public.usuarios set rol = 'obispo' where id = $1`, [U.carlos])).rejects.toThrow();
    await sql(`update public.usuarios set rol = 'miembro' where id = $1`, [U.carlos]);
  });
  it("predicacion_estado dice quién revisa: pastores y roles con el permiso, activos y de esta iglesia", async () => {
    await como("pedro");
    const { rows: [{ e }] } = await sql(`select public.predicacion_estado() as e`);
    expect(e.version).toBe(1);
    expect(e.revision_obligatoria).toBe(false);
    expect(e.pastores.map((p) => p.id).sort()).toEqual([U.pastor, U.anciano].sort());
    expect(e.soy_pastor).toBe(false);
    expect(e.puedo_revisar).toBe(false);
    await como("anciano");
    expect((await sql(`select public.predicacion_estado() as e`)).rows[0].e.soy_pastor).toBe(true);
    await como("admin");
    const { rows: [{ e: deAdmin }] } = await sql(`select public.predicacion_estado() as e`);
    expect(deAdmin.soy_pastor).toBe(false); // al administrador no le llegan los avisos…
    expect(deAdmin.puedo_revisar).toBe(true); // …pero puede revisar
    await como("super");
    expect((await sql(`select public.predicacion_estado() as e`)).rows[0].e.puedo_revisar).toBe(false);
  });
});

describe("mandar el bosquejo al pastor", () => {
  it("nadie más que quien predica (o arma el Setlist) lo puede mandar", async () => {
    await como("carlos");
    await expect(sql(`select public.bosquejo_pedir_revision($1)`, [PRED])).rejects.toThrow(/permiso/);
  });
  it("sin bosquejo escrito no se manda", async () => {
    await como("admin");
    await expect(sql(`select public.bosquejo_pedir_revision($1)`, [PRED_SIN])).rejects.toThrow(/Primero escribe/);
  });
  it("quien predica lo manda: queda por revisar, con la copia de lo guardado", async () => {
    await como("pedro");
    const { rows: [{ r }] } = await sql(`select public.bosquejo_pedir_revision($1) as r`, [PRED]);
    expect(r.estado).toBe("por_revisar");
    expect(r.copia.titulo).toBe("La gracia que transforma");
    expect(r.copia.puntos[0].titulo).toBe("La gracia nos encuentra");
    expect(r.enviado_por).toBe(U.pedro);
    expect(r.historial).toHaveLength(1);
    expect(r.historial[0]).toMatchObject({ tipo: "enviado", por: U.pedro });
  });
  it("nadie escribe la revisión directo, ni quien predica", async () => {
    await como("pedro");
    await expect(sql(`update public.revisiones_bosquejo set estado = 'aprobado' where item_servicio_id = $1`, [PRED])).resolves.toMatchObject({ affectedRows: 0 });
    await expect(sql(`insert into public.revisiones_bosquejo (item_servicio_id, evento_id, iglesia_id, estado) values ($1, $2, $3, 'aprobado')`, [PRED_SIN, E1, IG])).rejects.toThrow();
    await como("admin");
    const { rows } = await sql(`select estado from public.revisiones_bosquejo where item_servicio_id = $1`, [PRED]);
    expect(rows[0].estado).toBe("por_revisar");
  });
});

describe("el pastor lo revisa", () => {
  it("quien predica no puede aprobarse solo, ni un Supervisor, ni el pastor de otra iglesia", async () => {
    for (const u of ["pedro", "super", "otro", "inactivo"]) {
      await como(u);
      await expect(sql(`select public.bosquejo_devolver($1, '[]'::jsonb, true)`, [PRED])).rejects.toThrow(/permiso|no se ha mandado/);
    }
  });
  it("para devolverlo hace falta por lo menos un comentario", async () => {
    await como("pastor");
    await expect(sql(`select public.bosquejo_devolver($1, '[]'::jsonb, false)`, [PRED])).rejects.toThrow(/por lo menos un comentario/);
  });
  it("lo devuelve con comentarios y correcciones (limpios y recortados)", async () => {
    await como("pastor");
    const comentarios = [
      { id: "c1", parte: "titulo", texto: "Muy buen título, pero más corto", original: "La gracia que transforma", sugerencia: "Gracia que transforma" },
      { id: "c2", parte: "punto:p1", texto: "  Agrega un versículo  " },
      { parte: "general", texto: "" }, // vacío: se descarta
      "no es un comentario",
      { parte: "general", texto: "x".repeat(3000) },
    ];
    const { rows: [{ r }] } = await sql(`select public.bosquejo_devolver($1, $2::jsonb, false) as r`, [PRED, JSON.stringify(comentarios)]);
    expect(r.estado).toBe("devuelto");
    expect(r.revisado_por).toBe(U.pastor);
    expect(r.comentarios).toHaveLength(3);
    expect(r.comentarios[0]).toEqual({ id: "c1", parte: "titulo", texto: "Muy buen título, pero más corto", original: "La gracia que transforma", sugerencia: "Gracia que transforma" });
    expect(r.comentarios[1]).toEqual({ id: "c2", parte: "punto:p1", texto: "Agrega un versículo" });
    expect(r.comentarios[2].texto).toHaveLength(2000);
    expect(r.comentarios[2].id).toBeTruthy();
    expect(r.historial.map((h) => h.tipo)).toEqual(["enviado", "devuelto"]);
    expect(r.historial[1].comentarios).toBe(3);
  });
  it("corregido, quien predica lo vuelve a mandar y los comentarios siguen ahí para el pastor", async () => {
    await como("pedro");
    await sql(`update public.bosquejos set titulo = 'Gracia que transforma' where item_servicio_id = $1`, [PRED]);
    const { rows: [{ r }] } = await sql(`select public.bosquejo_pedir_revision($1) as r`, [PRED]);
    expect(r.estado).toBe("por_revisar");
    expect(r.copia.titulo).toBe("Gracia que transforma");
    expect(r.comentarios).toHaveLength(3);
    expect(r.historial.map((h) => h.tipo)).toEqual(["enviado", "devuelto", "enviado"]);
  });
  it("un rol propio con el permiso también lo aprueba, aunque sea sin comentarios", async () => {
    await como("anciano");
    const { rows: [{ r }] } = await sql(`select public.bosquejo_devolver($1, '[]'::jsonb, true) as r`, [PRED]);
    expect(r.estado).toBe("aprobado");
    expect(r.comentarios).toEqual([]);
    expect(r.revisado_por).toBe(U.anciano);
  });
});

describe("quién ve la revisión", () => {
  it("la ven quien predica, los pastores y el administrador; nadie más", async () => {
    for (const [u, ve] of [["pedro", 1], ["pastor", 1], ["anciano", 1], ["admin", 1], ["carlos", 0], ["super", 0], ["otro", 0], ["inactivo", 0]]) {
      await como(u);
      const { rows } = await sql(`select item_servicio_id from public.revisiones_bosquejo`);
      expect([u, rows.length]).toEqual([u, ve]);
    }
  });
});

describe("el ajuste de la iglesia", () => {
  it("solo el administrador hace obligatorio el visto bueno del pastor", async () => {
    await como("pastor");
    await expect(sql(`select public.predicacion_configurar(true)`)).rejects.toThrow(/permiso/);
    await como("admin");
    const { rows: [{ e }] } = await sql(`select public.predicacion_configurar(true) as e`);
    expect(e.revision_obligatoria).toBe(true);
    await como("pedro");
    expect((await sql(`select public.predicacion_estado() as e`)).rows[0].e.revision_obligatoria).toBe(true);
  });
  it("solo el administrador enciende el recordatorio del bosquejo 3 días antes, y solo en su iglesia", async () => {
    await como("pedro");
    expect((await sql(`select public.predicacion_estado() as e`)).rows[0].e.aviso_tres_dias).toBe(false);
    await como("pastor");
    await expect(sql(`select public.predicacion_aviso_tres_dias(true)`)).rejects.toThrow(/permiso/);
    await como("admin");
    const { rows: [{ e }] } = await sql(`select public.predicacion_aviso_tres_dias(true) as e`);
    expect(e.aviso_tres_dias).toBe(true);
    await comoServicio();
    const { rows } = await sql(`select id, aviso_bosquejo_tres_dias as a from public.iglesias where id in ($1, $2) order by id`, [IG, IG2]);
    expect(rows.map((r) => r.a)).toEqual([true, false]);
  });
  it("aprobar a quien pidió entrar con el enlace también acepta el rol Pastor", async () => {
    await comoServicio();
    const nuevo = "a2000000-0000-0000-0000-000000000009";
    await sql(`insert into auth.users (id, email) values ($1, 'nuevo@x.com')`, [nuevo]);
    await sql(`insert into public.solicitudes_ingreso (iglesia_id, usuario_id, email, nombre) values ($1, $2, 'nuevo@x.com', 'Nuevo')`, [IG, nuevo]);
    const { rows: [{ id }] } = await sql(`select id from public.solicitudes_ingreso where usuario_id = $1`, [nuevo]);
    await como("admin");
    await sql(`select public.wf_aprobar_solicitud($1, 'pastor')`, [id]);
    await comoServicio();
    expect((await sql(`select rol from public.usuarios where id = $1`, [nuevo])).rows[0].rol).toBe("pastor");
  });
});

describe("correr el SQL otra vez", () => {
  it("si Eldin lo pega dos veces no falla y no se pierde nada", async () => {
    const archivo = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "supabase", "migrations", "20261225000000_pastor_revisa_bosquejos.sql");
    const sqlMigracion = fs.readFileSync(archivo, "utf8").split("\n").filter((l) => !/^\s*alter publication supabase_realtime/i.test(l)).join("\n");
    await comoServicio();
    await expect(db.exec(sqlMigracion)).resolves.toBeTruthy();
    const { rows } = await sql(`select estado from public.revisiones_bosquejo where item_servicio_id = $1`, [PRED]);
    expect(rows[0].estado).toBe("aprobado");
  });
});
