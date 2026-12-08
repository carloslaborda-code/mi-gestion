/** Acceso a datos de presupuestos y catálogo de servicios (SQLite). */
import { getDb } from "../../lib/db";
import { fechaHoraLocal, hoyISO } from "../../lib/format";
import { esUltimoNumero, parseNumero, siguienteNumero } from "../../lib/numeracion";
import type { EstadoCliente, EstadoPresupuesto } from "../../types";
import { cambiarEstado as cambiarEstadoCliente } from "../clientes/api";
import { asignarPresupuesto } from "../proyectos/api";
import { totalesPresupuesto } from "./calculos";
import { esEditable, estaCaducado, estadoClienteTras, hayErrores, validarPresupuesto } from "./logic";
import type {
  Linea,
  LineaGuardada,
  Presupuesto,
  PresupuestoDatos,
  PresupuestoListado,
  Servicio,
  ServicioDatos,
} from "./types";

// ---------------------------------------------------------------- servicios

export async function listarServicios(): Promise<Servicio[]> {
  const db = await getDb();
  return db.select<Servicio[]>("SELECT * FROM servicios ORDER BY activo DESC, tipo, nombre COLLATE NOCASE");
}

export async function crearServicio(s: ServicioDatos): Promise<number> {
  const db = await getDb();
  const r = await db.execute(
    "INSERT INTO servicios (nombre, descripcion, precio_base_cent, tipo, activo) VALUES ($1, $2, $3, $4, $5)",
    [s.nombre, s.descripcion, s.precio_base_cent, s.tipo, s.activo],
  );
  return r.lastInsertId as number;
}

export async function actualizarServicio(id: number, s: ServicioDatos): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE servicios SET nombre = $1, descripcion = $2, precio_base_cent = $3, tipo = $4, activo = $5 WHERE id = $6",
    [s.nombre, s.descripcion, s.precio_base_cent, s.tipo, s.activo, id],
  );
}

/** Borra un servicio. Las líneas que lo usaban conservan concepto y precio. */
export async function borrarServicio(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM servicios WHERE id = $1", [id]);
}

/**
 * Carga un catálogo: los servicios con el mismo nombre se actualizan
 * (precio, tipo, descripción) y el resto se añaden.
 */
export async function cargarCatalogo(lista: ServicioDatos[]): Promise<{ nuevos: number; actualizados: number }> {
  const existentes = await listarServicios();
  const porNombre = new Map(existentes.map((s) => [s.nombre.toLocaleLowerCase("es"), s]));
  let nuevos = 0;
  let actualizados = 0;
  for (const s of lista) {
    const previo = porNombre.get(s.nombre.toLocaleLowerCase("es"));
    if (previo) {
      await actualizarServicio(previo.id, { ...s, activo: 1 });
      actualizados++;
    } else {
      await crearServicio(s);
      nuevos++;
    }
  }
  return { nuevos, actualizados };
}

// ---------------------------------------------------------------- presupuestos

/** Pasa a "caducado" los presupuestos enviados cuya validez ya terminó. */
export async function marcarCaducados(hoy = hoyISO()): Promise<number> {
  const db = await getDb();
  const enviados = await db.select<Presupuesto[]>("SELECT * FROM presupuestos WHERE estado = 'enviado'");
  const caducados = enviados.filter((p) => estaCaducado(p, hoy));
  for (const p of caducados) {
    await db.execute("UPDATE presupuestos SET estado = 'caducado' WHERE id = $1", [p.id]);
  }
  return caducados.length;
}

export async function listarPresupuestos(opciones: { clienteId?: number; hoy?: string } = {}): Promise<PresupuestoListado[]> {
  await marcarCaducados(opciones.hoy);
  const db = await getDb();
  const filtro = opciones.clienteId ? "WHERE p.cliente_id = $1" : "";
  const params = opciones.clienteId ? [opciones.clienteId] : [];
  const filas = await db.select<(Presupuesto & { cliente_nombre: string })[]>(
    `SELECT p.*, c.nombre_negocio AS cliente_nombre
     FROM presupuestos p JOIN clientes c ON c.id = p.cliente_id ${filtro}
     ORDER BY p.fecha DESC, p.numero DESC`,
    params,
  );
  const lineas = await db.select<LineaGuardada[]>(
    `SELECT l.* FROM presupuesto_lineas l JOIN presupuestos p ON p.id = l.presupuesto_id ${filtro}`,
    params,
  );
  const porPresupuesto = new Map<number, Linea[]>();
  for (const l of lineas) {
    const arr = porPresupuesto.get(l.presupuesto_id) ?? [];
    arr.push(l);
    porPresupuesto.set(l.presupuesto_id, arr);
  }
  return filas.map((p) => {
    const t = totalesPresupuesto(porPresupuesto.get(p.id) ?? [], p.retencion_pct, p.iva_pct);
    return { ...p, total_unico_cent: t.unico.total_cent, total_mensual_cent: t.mensual.total_cent };
  });
}

export async function obtenerPresupuesto(id: number): Promise<{ presupuesto: Presupuesto; lineas: LineaGuardada[] } | null> {
  const db = await getDb();
  const [presupuesto] = await db.select<Presupuesto[]>("SELECT * FROM presupuestos WHERE id = $1", [id]);
  if (!presupuesto) return null;
  const lineas = await db.select<LineaGuardada[]>(
    "SELECT * FROM presupuesto_lineas WHERE presupuesto_id = $1 ORDER BY orden, id",
    [id],
  );
  return { presupuesto, lineas };
}

async function numerosUsados(): Promise<string[]> {
  const db = await getDb();
  const filas = await db.select<{ numero: string }[]>("SELECT numero FROM presupuestos");
  return filas.map((f) => f.numero);
}

async function guardarLineas(presupuestoId: number, lineas: Linea[]): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM presupuesto_lineas WHERE presupuesto_id = $1", [presupuestoId]);
  for (const [orden, l] of lineas.entries()) {
    await db.execute(
      `INSERT INTO presupuesto_lineas
         (presupuesto_id, servicio_id, concepto, cantidad, precio_unitario_cent, descuento_pct, tipo, orden)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [presupuestoId, l.servicio_id, l.concepto.trim(), l.cantidad, l.precio_unitario_cent, l.descuento_pct, l.tipo, orden],
    );
  }
}

function comprobar(d: PresupuestoDatos, anioNumero?: number) {
  const e = validarPresupuesto(d, anioNumero);
  if (hayErrores(e)) {
    const primero = e.cliente_id ?? e.fecha ?? e.validez_dias ?? e.retencion_pct ?? e.lineas ?? Object.values(e.linea ?? {})[0];
    throw new Error(primero ?? "Datos no válidos.");
  }
}

const camposDiseno = (d: PresupuestoDatos) => [d.plantilla_id ?? null, d.portada_imagen_ruta ?? null, d.intro ?? null, d.paginas_json ?? null];

/** Crea un presupuesto en borrador con el siguiente número del año de su fecha. */
export async function crearPresupuesto(d: PresupuestoDatos): Promise<{ id: number; numero: string }> {
  comprobar(d);
  const db = await getDb();
  const numero = siguienteNumero(await numerosUsados(), "P", Number(d.fecha.slice(0, 4)));
  const r = await db.execute(
    `INSERT INTO presupuestos (numero, cliente_id, fecha, validez_dias, estado, retencion_pct, notas, condiciones, creado_en,
                               plantilla_id, portada_imagen_ruta, intro, paginas_json, proyecto_id)
     VALUES ($1, $2, $3, $4, 'borrador', $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [numero, d.cliente_id, d.fecha, d.validez_dias, d.retencion_pct, d.notas, d.condiciones, fechaHoraLocal(), ...camposDiseno(d), d.proyecto_id ?? null],
  );
  const id = r.lastInsertId as number;
  await guardarLineas(id, d.lineas);
  return { id, numero };
}

export async function actualizarPresupuesto(id: number, d: PresupuestoDatos): Promise<void> {
  const actual = await obtenerPresupuesto(id);
  if (!actual) throw new Error("El presupuesto no existe.");
  if (!esEditable(actual.presupuesto.estado)) throw new Error("Un presupuesto aceptado no se puede modificar.");
  comprobar(d, parseNumero(actual.presupuesto.numero)?.anio);
  const db = await getDb();
  await db.execute(
    `UPDATE presupuestos SET cliente_id = $1, fecha = $2, validez_dias = $3, retencion_pct = $4, notas = $5, condiciones = $6,
                             plantilla_id = $7, portada_imagen_ruta = $8, intro = $9, paginas_json = $10
     WHERE id = $11`,
    [d.cliente_id, d.fecha, d.validez_dias, d.retencion_pct, d.notas, d.condiciones, ...camposDiseno(d), id],
  );
  if (d.proyecto_id !== undefined && d.proyecto_id !== actual.presupuesto.proyecto_id) await asignarPresupuesto(id, d.proyecto_id);
  await guardarLineas(id, d.lineas);
}

/** ¿Se puede borrar? Solo el último número de su año, para no dejar huecos. */
export async function sePuedeBorrar(numero: string): Promise<boolean> {
  return esUltimoNumero(numero, await numerosUsados());
}

export async function borrarPresupuesto(id: number): Promise<void> {
  const actual = await obtenerPresupuesto(id);
  if (!actual) return;
  if (!(await sePuedeBorrar(actual.presupuesto.numero))) {
    throw new Error(
      "Solo se puede borrar el último presupuesto del año, para que la numeración no tenga huecos. Márcalo como rechazado.",
    );
  }
  if (await tieneDerivados(id)) throw new Error("Este presupuesto tiene facturas o cuotas asociadas.");
  const db = await getDb();
  await db.execute("DELETE FROM presupuestos WHERE id = $1", [id]);
}

/** ¿Tiene facturas o cuotas recurrentes creadas a partir de él? */
export async function tieneDerivados(id: number): Promise<boolean> {
  const db = await getDb();
  const [r] = await db.select<{ n: number }[]>(
    `SELECT (SELECT COUNT(*) FROM facturas WHERE presupuesto_id = $1) + (SELECT COUNT(*) FROM recurrentes WHERE presupuesto_id = $1) AS n`,
    [id],
  );
  return r.n > 0;
}

/** Copia un presupuesto como borrador nuevo, con fecha de hoy. */
export async function duplicarPresupuesto(id: number, hoy = hoyISO()): Promise<{ id: number; numero: string }> {
  const actual = await obtenerPresupuesto(id);
  if (!actual) throw new Error("El presupuesto no existe.");
  const p = actual.presupuesto;
  return crearPresupuesto({
    cliente_id: p.cliente_id,
    fecha: hoy,
    validez_dias: p.validez_dias,
    retencion_pct: p.retencion_pct,
    notas: p.notas,
    condiciones: p.condiciones,
    plantilla_id: p.plantilla_id,
    portada_imagen_ruta: p.portada_imagen_ruta,
    intro: p.intro,
    paginas_json: p.paginas_json,
    proyecto_id: p.proyecto_id,
    lineas: actual.lineas.map(({ servicio_id, concepto, cantidad, precio_unitario_cent, descuento_pct, tipo }) => ({
      servicio_id,
      concepto,
      cantidad,
      precio_unitario_cent,
      descuento_pct,
      tipo,
    })),
  });
}

/**
 * Cambia el estado del presupuesto. Al enviarlo guarda la fecha de envío
 * (para el panel) y mueve al cliente en el embudo; al aceptarlo, el cliente
 * pasa a Ganado. Devuelve el nuevo estado del cliente si ha cambiado.
 */
export async function cambiarEstadoPresupuesto(id: number, estado: EstadoPresupuesto): Promise<EstadoCliente | null> {
  const db = await getDb();
  const actual = await obtenerPresupuesto(id);
  if (!actual) throw new Error("El presupuesto no existe.");
  const p = actual.presupuesto;
  if (p.estado === "aceptado" && estado !== "aceptado" && (await tieneDerivados(id))) {
    throw new Error("Ya tiene facturas o cuotas creadas: no se puede deshacer la aceptación.");
  }
  if (estado === "enviado" && !p.enviado_en) {
    await db.execute("UPDATE presupuestos SET estado = $1, enviado_en = $2 WHERE id = $3", [estado, fechaHoraLocal(), id]);
  } else {
    await db.execute("UPDATE presupuestos SET estado = $1 WHERE id = $2", [estado, id]);
  }
  const [cliente] = await db.select<{ id: number; estado: EstadoCliente }[]>(
    "SELECT id, estado FROM clientes WHERE id = $1",
    [p.cliente_id],
  );
  const nuevo = cliente ? estadoClienteTras(cliente.estado, estado) : null;
  if (cliente && nuevo) await cambiarEstadoCliente(cliente, nuevo);
  return nuevo;
}

/** Valores del último presupuesto, para proponerlos en uno nuevo. */
export async function valoresUltimoPresupuesto(): Promise<Pick<Presupuesto, "condiciones" | "retencion_pct" | "validez_dias"> | null> {
  const db = await getDb();
  const [p] = await db.select<Pick<Presupuesto, "condiciones" | "retencion_pct" | "validez_dias">[]>(
    "SELECT condiciones, retencion_pct, validez_dias FROM presupuestos ORDER BY id DESC LIMIT 1",
  );
  return p ?? null;
}
