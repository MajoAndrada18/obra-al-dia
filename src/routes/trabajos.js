const express = require('express');
const pool = require('../db');
const v = require('../validar');

const router = express.Router();
const ESTADOS = ['pendiente', 'en_curso', 'terminado', 'cancelado'];

function leerTrabajo(body) {
  return {
    cliente_id: v.entero(body.cliente_id, 'cliente_id', { requerido: true, min: 1 }),
    titulo: v.texto(body.titulo, 'titulo', { requerido: true, max: 120 }),
    descripcion: v.texto(body.descripcion, 'descripcion', { max: 2000 }),
    direccion: v.texto(body.direccion, 'direccion', { max: 150 }),
    estado: v.opcion(body.estado, 'estado', ESTADOS) || 'pendiente',
  };
}

async function existeCliente(id) {
  const [[fila]] = await pool.query('SELECT id FROM clientes WHERE id = ?', [id]);
  return Boolean(fila);
}

// GET /api/trabajos?estado=pendiente&cliente_id=1 → lista con el nombre del cliente
router.get('/', async (req, res) => {
  const estado = v.opcion(req.query.estado, 'estado', ESTADOS);
  const clienteId = v.entero(req.query.cliente_id, 'cliente_id', { min: 1 });

  const filtros = [];
  const valores = [];
  if (estado) { filtros.push('t.estado = ?'); valores.push(estado); }
  if (clienteId) { filtros.push('t.cliente_id = ?'); valores.push(clienteId); }
  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';

  const [trabajos] = await pool.query(
    `SELECT t.*, c.nombre AS cliente_nombre
       FROM trabajos t
       JOIN clientes c ON c.id = t.cliente_id
       ${where}
      ORDER BY t.creado_en DESC`,
    valores
  );
  res.json(trabajos);
});

// GET /api/trabajos/:id → el trabajo con su cliente y sus turnos
router.get('/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const [[trabajo]] = await pool.query(
    `SELECT t.*, c.nombre AS cliente_nombre, c.telefono AS cliente_telefono,
            COALESCE(t.direccion, c.direccion) AS direccion_trabajo
       FROM trabajos t
       JOIN clientes c ON c.id = t.cliente_id
      WHERE t.id = ?`,
    [id]
  );
  if (!trabajo) return res.status(404).json({ error: 'Trabajo no encontrado' });

  const [[turnos], [materiales], [fotos]] = await Promise.all([
    pool.query('SELECT * FROM turnos WHERE trabajo_id = ? ORDER BY fecha, hora_inicio', [id]),
    pool.query('SELECT * FROM materiales WHERE trabajo_id = ? ORDER BY id', [id]),
    pool.query('SELECT id, descripcion, creado_en FROM fotos WHERE trabajo_id = ? ORDER BY id', [id]),
  ]);

  // MySQL devuelve los DECIMAL como texto ("2.50"): se pasan a número
  const num = (valor) => (valor === null ? null : Number(valor));
  for (const tu of turnos) tu.horas_reales = num(tu.horas_reales);
  for (const m of materiales) {
    m.cantidad = num(m.cantidad);
    m.precio_unitario = num(m.precio_unitario);
  }

  // Totales: horas de los turnos realizados y plata en materiales (solo los que tienen precio)
  const horas_totales = turnos
    .filter((tu) => tu.estado === 'realizado' && tu.horas_reales !== null)
    .reduce((suma, tu) => suma + tu.horas_reales, 0);
  const total_materiales = materiales
    .filter((m) => m.precio_unitario !== null)
    .reduce((suma, m) => suma + Math.round(m.cantidad * m.precio_unitario * 100), 0) / 100;
  const materiales_sin_precio = materiales.filter((m) => m.precio_unitario === null).length;

  res.json({ ...trabajo, turnos, materiales, fotos, horas_totales, total_materiales, materiales_sin_precio });
});

// POST /api/trabajos → crea un trabajo para un cliente
router.post('/', async (req, res) => {
  const t = leerTrabajo(req.body);
  if (!(await existeCliente(t.cliente_id))) return res.status(400).json({ error: 'El cliente no existe' });

  const [resultado] = await pool.query(
    'INSERT INTO trabajos (cliente_id, titulo, descripcion, direccion, estado) VALUES (?, ?, ?, ?, ?)',
    [t.cliente_id, t.titulo, t.descripcion, t.direccion, t.estado]
  );
  res.status(201).json({ id: resultado.insertId, ...t });
});

// PUT /api/trabajos/:id → modifica un trabajo (incluido su estado)
router.put('/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const t = leerTrabajo(req.body);
  if (!(await existeCliente(t.cliente_id))) return res.status(400).json({ error: 'El cliente no existe' });

  const [resultado] = await pool.query(
    'UPDATE trabajos SET cliente_id = ?, titulo = ?, descripcion = ?, direccion = ?, estado = ? WHERE id = ?',
    [t.cliente_id, t.titulo, t.descripcion, t.direccion, t.estado, id]
  );
  if (resultado.affectedRows === 0) return res.status(404).json({ error: 'Trabajo no encontrado' });
  res.json({ id, ...t });
});

module.exports = router;
