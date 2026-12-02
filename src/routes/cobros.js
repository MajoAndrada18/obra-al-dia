// Cobros: lo que se debe por cada trabajo, adicionales, pagos y recibos
const express = require('express');
const pool = require('../db');
const v = require('../validar');
const { hoy } = require('../fechas');
const archivos = require('../archivos');
const { calcularCuentas, cuentaDeTrabajo, aCentavos, aPesos } = require('../cobros/cuentas');
const { generarRecibo, nombreRecibo } = require('../cobros/recibo');
const { leerConfiguracion } = require('./configuracion');

const router = express.Router();
const MEDIOS = ['efectivo', 'transferencia', 'mercado_pago', 'otro'];
const MAX_MONTO = 9999999999;

async function existeTrabajo(id) {
  const [[fila]] = await pool.query('SELECT id FROM trabajos WHERE id = ?', [id]);
  return Boolean(fila);
}

// GET /api/cobros/deudas → los trabajos con saldo pendiente, el que debe hace más tiempo primero
router.get('/deudas', async (req, res) => {
  const cuentas = [...(await calcularCuentas()).values()];
  const ordenar = (lista) => lista.sort((a, b) => (a.debe_desde || '9999').localeCompare(b.debe_desde || '9999'));
  const deudas = ordenar(cuentas.filter((c) => c.saldo > 0));
  const aFavor = ordenar(cuentas.filter((c) => c.saldo < 0));
  res.json({
    total_adeudado: aPesos(deudas.reduce((suma, c) => suma + aCentavos(c.saldo), 0)),
    deudas,
    a_favor: aFavor, // pagaron de más: poco común, pero mejor mostrarlo
  });
});

// GET /api/cobros/trabajo/:id → la cuenta del trabajo con sus adicionales y pagos
router.get('/trabajo/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const cuenta = await cuentaDeTrabajo(id);
  if (!cuenta) return res.status(404).json({ error: 'Trabajo no encontrado' });

  const [[adicionales], [pagos]] = await Promise.all([
    pool.query('SELECT * FROM adicionales WHERE trabajo_id = ? ORDER BY fecha, id', [id]),
    pool.query('SELECT * FROM pagos WHERE trabajo_id = ? ORDER BY fecha, id', [id]),
  ]);
  for (const a of adicionales) a.monto = Number(a.monto);
  for (const p of pagos) p.monto = Number(p.monto);
  res.json({ ...cuenta, lista_adicionales: adicionales, pagos });
});

// PUT /api/cobros/trabajo/:id/monto { monto_manual } → lo que se cobra si no hay presupuesto (vacío para quitarlo)
router.put('/trabajo/:id/monto', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const monto = v.decimal(req.body.monto_manual, 'monto a cobrar', { min: 0, max: MAX_MONTO });
  const [resultado] = await pool.query('UPDATE trabajos SET monto_manual = ? WHERE id = ?', [monto, id]);
  if (resultado.affectedRows === 0) return res.status(404).json({ error: 'Trabajo no encontrado' });
  res.json(await cuentaDeTrabajo(id));
});

// ---------- Adicionales ----------

// POST /api/cobros/adicionales { trabajo_id, descripcion, monto, fecha }
router.post('/adicionales', async (req, res) => {
  const trabajoId = v.entero(req.body.trabajo_id, 'trabajo_id', { requerido: true, min: 1 });
  const descripcion = v.texto(req.body.descripcion, 'descripción', { requerido: true, max: 200 });
  const monto = v.decimal(req.body.monto, 'monto', { requerido: true, min: 0.01, max: MAX_MONTO });
  const fecha = v.fecha(req.body.fecha, 'fecha') || hoy();
  if (!(await existeTrabajo(trabajoId))) return res.status(400).json({ error: 'El trabajo no existe' });

  const [resultado] = await pool.query(
    'INSERT INTO adicionales (trabajo_id, descripcion, monto, fecha) VALUES (?, ?, ?, ?)',
    [trabajoId, descripcion, monto, fecha]
  );
  res.status(201).json({ id: resultado.insertId, trabajo_id: trabajoId, descripcion, monto, fecha });
});

// DELETE /api/cobros/adicionales/:id
router.delete('/adicionales/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const [resultado] = await pool.query('DELETE FROM adicionales WHERE id = ?', [id]);
  if (resultado.affectedRows === 0) return res.status(404).json({ error: 'Adicional no encontrado' });
  res.json({ ok: true });
});

// ---------- Pagos ----------

// POST /api/cobros/pagos { trabajo_id, fecha, monto, medio, nota }
router.post('/pagos', async (req, res) => {
  const trabajoId = v.entero(req.body.trabajo_id, 'trabajo_id', { requerido: true, min: 1 });
  const pago = {
    fecha: v.fecha(req.body.fecha, 'fecha') || hoy(),
    monto: v.decimal(req.body.monto, 'monto', { requerido: true, min: 0.01, max: MAX_MONTO }),
    medio: v.opcion(req.body.medio, 'medio de pago', MEDIOS, { requerido: true }),
    nota: v.texto(req.body.nota, 'nota', { max: 300 }),
  };
  if (!(await existeTrabajo(trabajoId))) return res.status(400).json({ error: 'El trabajo no existe' });

  // El número de recibo sale de un contador que solo avanza (en configuracion): si se borra un pago,
  // su número no se vuelve a usar, así nunca hay dos recibos distintos con el mismo número.
  // Se toma y se guarda en una transacción (FOR UPDATE) para que dos pagos al mismo tiempo no reciban el mismo.
  const conexion = await pool.getConnection();
  let id;
  try {
    await conexion.beginTransaction();
    await conexion.query('INSERT IGNORE INTO configuracion (id) VALUES (1)');
    const [[{ ultimo }]] = await conexion.query(
      `SELECT GREATEST(c.ultimo_recibo, COALESCE((SELECT MAX(numero_recibo) FROM pagos), 0)) AS ultimo
         FROM configuracion c WHERE c.id = 1 FOR UPDATE`
    );
    const numero = ultimo + 1;
    await conexion.query('UPDATE configuracion SET ultimo_recibo = ? WHERE id = 1', [numero]);
    const [resultado] = await conexion.query(
      'INSERT INTO pagos (trabajo_id, numero_recibo, fecha, monto, medio, nota) VALUES (?, ?, ?, ?, ?, ?)',
      [trabajoId, numero, pago.fecha, pago.monto, pago.medio, pago.nota]
    );
    await conexion.commit();
    id = resultado.insertId;
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
  const [[guardado]] = await pool.query('SELECT * FROM pagos WHERE id = ?', [id]);
  guardado.monto = Number(guardado.monto);
  res.status(201).json(guardado);
});

// DELETE /api/cobros/pagos/:id → por si se cargó mal (el número de recibo no se reutiliza)
router.delete('/pagos/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const [resultado] = await pool.query('DELETE FROM pagos WHERE id = ?', [id]);
  if (resultado.affectedRows === 0) return res.status(404).json({ error: 'Pago no encontrado' });
  res.json({ ok: true });
});

// GET /api/cobros/pagos/:id/recibo → el PDF del recibo (?descargar=1 para bajarlo)
router.get('/pagos/:id/recibo', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const [[pago]] = await pool.query(
    `SELECT p.*, t.titulo, c.nombre AS cliente_nombre
       FROM pagos p JOIN trabajos t ON t.id = p.trabajo_id JOIN clientes c ON c.id = t.cliente_id
      WHERE p.id = ?`,
    [id]
  );
  if (!pago) return res.status(404).json({ error: 'Pago no encontrado' });
  pago.monto = Number(pago.monto);

  // Lo pagado hasta este recibo: este pago y los anteriores (por fecha; si es la misma fecha, por orden de carga)
  const [[{ hasta }]] = await pool.query(
    'SELECT COALESCE(SUM(monto), 0) AS hasta FROM pagos WHERE trabajo_id = ? AND (fecha < ? OR (fecha = ? AND id <= ?))',
    [pago.trabajo_id, pago.fecha, pago.fecha, pago.id]
  );
  // El total, como era en la fecha del pago: sin los adicionales que se agregaron después.
  // Así el recibo da los mismos números aunque se vuelva a descargar más adelante.
  const [[{ posteriores }]] = await pool.query(
    'SELECT COALESCE(SUM(monto), 0) AS posteriores FROM adicionales WHERE trabajo_id = ? AND fecha > ?',
    [pago.trabajo_id, pago.fecha]
  );
  const actual = await cuentaDeTrabajo(pago.trabajo_id);
  const cuenta = { ...actual, total: aPesos(aCentavos(actual.total) - aCentavos(posteriores)) };
  const config = await leerConfiguracion();

  const modo = req.query.descargar ? 'attachment' : 'inline';
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `${modo}; filename="${nombreRecibo(pago)}"`);
  res.set('Cache-Control', 'no-store');
  generarRecibo(pago, cuenta, Number(hasta), config, archivos.ruta(config.logo_archivo), res);
});

module.exports = router;
