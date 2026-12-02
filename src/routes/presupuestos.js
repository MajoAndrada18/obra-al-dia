const express = require('express');
const pool = require('../db');
const v = require('../validar');
const { hoy, sumarDias } = require('../fechas');
const { calcularTotales } = require('../presupuestos/calculo');
const { generarPDF, nombreArchivo } = require('../presupuestos/pdf');
const { leerConfiguracion } = require('./configuracion');
const archivos = require('../archivos');

const router = express.Router();

const TIPOS_ITEM = ['material', 'mano_obra'];
const MAX_ITEMS = 200;

// A qué estados se puede pasar desde cada estado.
// "reemplazado" no se elige: se pone solo cuando se envía la versión nueva.
const CAMBIOS_PERMITIDOS = {
  borrador: ['enviado'],
  enviado: ['aceptado', 'rechazado', 'borrador'], // volver a borrador: por si lo marcó enviado sin querer
  aceptado: ['enviado'],
  rechazado: ['enviado'],
  reemplazado: [],
};

// ---------- Leer ----------

const num = (valor) => (valor === null || valor === undefined ? null : Number(valor));

// Trae un presupuesto con su trabajo, cliente, renglones y totales
async function cargarPresupuesto(id, conexion = pool) {
  const [[p]] = await conexion.query(
    `SELECT p.*, t.titulo, t.descripcion AS trabajo_descripcion, t.cliente_id,
            COALESCE(t.direccion, c.direccion) AS direccion,
            c.nombre AS cliente_nombre, c.telefono AS cliente_telefono
       FROM presupuestos p
       JOIN trabajos t ON t.id = p.trabajo_id
       JOIN clientes c ON c.id = t.cliente_id
      WHERE p.id = ?`,
    [id]
  );
  if (!p) return null;

  const [items] = await conexion.query(
    'SELECT * FROM presupuesto_items WHERE presupuesto_id = ? ORDER BY orden, id',
    [id]
  );
  for (const i of items) {
    i.cantidad = num(i.cantidad);
    i.precio_unitario = num(i.precio_unitario);
  }
  p.descuento_valor = num(p.descuento_valor);
  p.con_iva = Boolean(p.con_iva);
  p.items = items;
  return completar(p);
}

// Agrega lo que se calcula: totales, fecha de vencimiento y si está vencido
function completar(p) {
  p.vence_el = sumarDias(p.fecha, p.validez_dias);
  p.estado_actual = p.estado === 'enviado' && p.vence_el < hoy() ? 'vencido' : p.estado;
  if (p.items) p.totales = calcularTotales(p);
  return p;
}

// GET /api/presupuestos/frecuentes → para sugerir renglones al escribir.
// Materiales: los de los trabajos y los de presupuestos anteriores. Mano de obra: la de presupuestos anteriores.
// Cada descripción aparece una vez, con la última unidad y el último precio que usó.
router.get('/frecuentes', async (req, res) => {
  const [filas] = await pool.query(
    `SELECT 'material' AS tipo, nombre AS descripcion, unidad, precio_unitario, creado_en AS cuando FROM materiales
     UNION ALL
     SELECT i.tipo, i.descripcion, i.unidad, i.precio_unitario, p.creado_en
       FROM presupuesto_items i JOIN presupuestos p ON p.id = i.presupuesto_id
     ORDER BY cuando`
  );

  // Se agrupa sin distinguir mayúsculas ni tildes: "Térmica" y "termica" son lo mismo
  const clave = (texto) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  const grupos = { material: new Map(), mano_obra: new Map() };
  for (const f of filas) {
    const mapa = grupos[f.tipo];
    const k = clave(f.descripcion);
    const g = mapa.get(k) || { descripcion: f.descripcion, usos: 0, unidad: null, precio_unitario: null };
    g.usos += 1;
    g.descripcion = f.descripcion; // queda la forma escrita más reciente
    if (f.unidad) g.unidad = f.unidad;
    if (f.precio_unitario !== null) g.precio_unitario = Number(f.precio_unitario);
    mapa.set(k, g);
  }
  const ordenar = (mapa) => [...mapa.values()].sort((a, b) => b.usos - a.usos || a.descripcion.localeCompare(b.descripcion)).slice(0, 300);
  res.json({ material: ordenar(grupos.material), mano_obra: ordenar(grupos.mano_obra) });
});

// GET /api/presupuestos?trabajo_id=1 → los presupuestos de un trabajo, con su total
router.get('/', async (req, res) => {
  const trabajoId = v.entero(req.query.trabajo_id, 'trabajo_id', { requerido: true, min: 1 });
  const [ids] = await pool.query(
    'SELECT id FROM presupuestos WHERE trabajo_id = ? ORDER BY numero DESC, version DESC',
    [trabajoId]
  );
  const presupuestos = await Promise.all(ids.map(({ id }) => cargarPresupuesto(id)));
  // Para la lista alcanza con los totales: no hace falta mandar todos los renglones
  res.json(presupuestos.map(({ items, ...p }) => ({ ...p, cantidad_items: items.length })));
});

// GET /api/presupuestos/:id
router.get('/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const p = await cargarPresupuesto(id);
  if (!p) return res.status(404).json({ error: 'Presupuesto no encontrado' });
  res.json(p);
});

// ---------- Crear ----------

// Inserta renglones de a muchos en una sola consulta
async function insertarItems(conexion, presupuestoId, items) {
  if (!items.length) return;
  await conexion.query(
    'INSERT INTO presupuesto_items (presupuesto_id, tipo, descripcion, cantidad, unidad, precio_unitario, orden) VALUES ?',
    [items.map((i, orden) => [presupuestoId, i.tipo, i.descripcion, i.cantidad, i.unidad, i.precio_unitario, orden])]
  );
}

// Ejecuta varias consultas como una sola: o se guardan todas, o ninguna
async function enTransaccion(trabajo) {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();
    const resultado = await trabajo(conexion);
    await conexion.commit();
    return resultado;
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

// POST /api/presupuestos { trabajo_id } → crea un borrador con los materiales del trabajo
// y los textos por defecto de la configuración
router.post('/', async (req, res) => {
  const trabajoId = v.entero(req.body.trabajo_id, 'trabajo_id', { requerido: true, min: 1 });
  const [[trabajo]] = await pool.query('SELECT id FROM trabajos WHERE id = ?', [trabajoId]);
  if (!trabajo) return res.status(400).json({ error: 'El trabajo no existe' });
  const config = await leerConfiguracion();

  const id = await enTransaccion(async (conexion) => {
    // El número sigue al último. FOR UPDATE evita que dos pedidos al mismo tiempo tomen el mismo número.
    const [[{ ultimo }]] = await conexion.query('SELECT COALESCE(MAX(numero), 0) AS ultimo FROM presupuestos FOR UPDATE');
    const [resultado] = await conexion.query(
      `INSERT INTO presupuestos (numero, version, trabajo_id, fecha, validez_dias, forma_pago, notas, con_iva)
       VALUES (?, 1, ?, ?, ?, ?, ?, ?)`,
      [ultimo + 1, trabajoId, hoy(), config.validez_dias, config.forma_pago_defecto, config.notas_defecto, config.cobra_iva]
    );
    const [materiales] = await conexion.query(
      'SELECT nombre, cantidad, unidad, precio_unitario FROM materiales WHERE trabajo_id = ? ORDER BY id',
      [trabajoId]
    );
    await insertarItems(conexion, resultado.insertId, materiales.map((m) => ({
      tipo: 'material', descripcion: m.nombre, cantidad: m.cantidad, unidad: m.unidad, precio_unitario: m.precio_unitario,
    })));
    return resultado.insertId;
  });
  res.status(201).json(await cargarPresupuesto(id));
});

// POST /api/presupuestos/:id/version → copia un presupuesto ya enviado para hacerle cambios.
// La versión anterior queda como está hasta que se envíe la nueva.
router.post('/:id/version', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const original = await cargarPresupuesto(id);
  if (!original) return res.status(404).json({ error: 'Presupuesto no encontrado' });
  if (original.estado === 'borrador') {
    return res.status(400).json({ error: 'Este presupuesto todavía es un borrador: se puede modificar directamente' });
  }

  // Si ya hay un borrador de este número, se usa ese en vez de crear otro
  const [[borrador]] = await pool.query(
    "SELECT id FROM presupuestos WHERE numero = ? AND estado = 'borrador'",
    [original.numero]
  );
  if (borrador) return res.status(409).json({ error: 'Ya hay una versión nueva en borrador', id: borrador.id });

  const nuevoId = await enTransaccion(async (conexion) => {
    const [[{ ultima }]] = await conexion.query(
      'SELECT MAX(version) AS ultima FROM presupuestos WHERE numero = ? FOR UPDATE',
      [original.numero]
    );
    const [resultado] = await conexion.query(
      `INSERT INTO presupuestos (numero, version, trabajo_id, reemplaza_a, fecha, validez_dias, forma_pago, notas,
                                 descuento_tipo, descuento_valor, con_iva)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [original.numero, ultima + 1, original.trabajo_id, original.id, hoy(), original.validez_dias,
        original.forma_pago, original.notas, original.descuento_tipo, original.descuento_valor, original.con_iva]
    );
    await insertarItems(conexion, resultado.insertId, original.items);
    return resultado.insertId;
  });
  res.status(201).json(await cargarPresupuesto(nuevoId));
});

// ---------- Modificar ----------

function leerItems(lista) {
  if (!Array.isArray(lista)) throw new v.ErrorValidacion('Los renglones tienen que venir en una lista');
  if (lista.length > MAX_ITEMS) throw new v.ErrorValidacion(`Un presupuesto admite hasta ${MAX_ITEMS} renglones`);
  return lista.map((item, i) => {
    const n = i + 1;
    return {
      tipo: v.opcion(item.tipo, `tipo (renglón ${n})`, TIPOS_ITEM, { requerido: true }),
      descripcion: v.texto(item.descripcion, `descripción (renglón ${n})`, { requerido: true, max: 200 }),
      cantidad: v.decimal(item.cantidad, `cantidad (renglón ${n})`, { requerido: true, min: 0.01, max: 99999999 }),
      unidad: v.texto(item.unidad, `unidad (renglón ${n})`, { max: 20 }),
      precio_unitario: v.decimal(item.precio_unitario, `precio (renglón ${n})`, { min: 0, max: 9999999999 }),
    };
  });
}

// PUT /api/presupuestos/:id → guarda un borrador (datos y todos sus renglones)
router.put('/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const b = req.body;
  const actual = await cargarPresupuesto(id);
  if (!actual) return res.status(404).json({ error: 'Presupuesto no encontrado' });
  if (actual.estado !== 'borrador') {
    return res.status(409).json({ error: 'Solo se puede modificar un borrador. Para cambiar uno enviado, hacé una versión nueva.' });
  }

  const datos = {
    fecha: v.fecha(b.fecha, 'fecha', { requerido: true }),
    validez_dias: v.entero(b.validez_dias, 'validez (días)', { requerido: true, min: 1, max: 365 }),
    forma_pago: v.texto(b.forma_pago, 'forma de pago', { max: 500 }),
    notas: v.texto(b.notas, 'notas', { max: 1000 }),
    descuento_tipo: v.opcion(b.descuento_tipo, 'tipo de descuento', ['porcentaje', 'monto']),
    descuento_valor: null,
  };
  if (datos.descuento_tipo) {
    datos.descuento_valor = v.decimal(b.descuento_valor, 'descuento', {
      requerido: true, min: 0, max: datos.descuento_tipo === 'porcentaje' ? 100 : 9999999999,
    });
  }
  const items = leerItems(b.items);

  await enTransaccion(async (conexion) => {
    await conexion.query(
      `UPDATE presupuestos SET fecha = ?, validez_dias = ?, forma_pago = ?, notas = ?, descuento_tipo = ?, descuento_valor = ?
        WHERE id = ?`,
      [datos.fecha, datos.validez_dias, datos.forma_pago, datos.notas, datos.descuento_tipo, datos.descuento_valor, id]
    );
    // Los renglones se reemplazan todos: es lo más simple y el formulario siempre manda la lista completa
    await conexion.query('DELETE FROM presupuesto_items WHERE presupuesto_id = ?', [id]);
    await insertarItems(conexion, id, items);
  });
  res.json(await cargarPresupuesto(id));
});

// PUT /api/presupuestos/:id/estado { estado }
router.put('/:id/estado', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const nuevo = v.opcion(req.body.estado, 'estado', ['borrador', 'enviado', 'aceptado', 'rechazado'], { requerido: true });
  const p = await cargarPresupuesto(id);
  if (!p) return res.status(404).json({ error: 'Presupuesto no encontrado' });
  if (p.estado === nuevo) return res.json(p); // ya estaba así (por ejemplo, se compartió dos veces)
  if (!CAMBIOS_PERMITIDOS[p.estado].includes(nuevo)) {
    return res.status(409).json({ error: `No se puede pasar de "${p.estado}" a "${nuevo}"` });
  }

  if (nuevo === 'enviado') {
    if (!p.items.length) return res.status(400).json({ error: 'El presupuesto no tiene renglones' });
    const faltan = p.totales.items_sin_precio;
    if (faltan) {
      return res.status(400).json({ error: `Falta el precio en ${faltan} renglón${faltan > 1 ? 'es' : ''}` });
    }
  }

  await enTransaccion(async (conexion) => {
    await conexion.query(
      'UPDATE presupuestos SET estado = ?, enviado_en = COALESCE(enviado_en, IF(? = \'enviado\', NOW(), NULL)) WHERE id = ?',
      [nuevo, nuevo, id]
    );
    // Al enviar una versión nueva, la anterior queda reemplazada
    if (nuevo === 'enviado' && p.reemplaza_a) {
      await conexion.query("UPDATE presupuestos SET estado = 'reemplazado' WHERE id = ?", [p.reemplaza_a]);
    }
  });
  res.json(await cargarPresupuesto(id));
});

// DELETE /api/presupuestos/:id → descarta un borrador (los enviados quedan como registro)
router.delete('/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const p = await cargarPresupuesto(id);
  if (!p) return res.status(404).json({ error: 'Presupuesto no encontrado' });
  if (p.estado !== 'borrador') return res.status(409).json({ error: 'Solo se pueden borrar los borradores' });
  await pool.query('DELETE FROM presupuestos WHERE id = ?', [id]);
  res.json({ ok: true });
});

// ---------- PDF ----------

// GET /api/presupuestos/:id/pdf → el PDF (?descargar=1 para bajarlo en vez de verlo)
router.get('/:id/pdf', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const p = await cargarPresupuesto(id);
  if (!p) return res.status(404).json({ error: 'Presupuesto no encontrado' });
  const config = await leerConfiguracion();

  const modo = req.query.descargar ? 'attachment' : 'inline';
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `${modo}; filename="${nombreArchivo(p)}"`);
  res.set('Cache-Control', 'no-store');
  generarPDF(p, config, archivos.ruta(config.logo_archivo), res);
});

module.exports = router;
