const express = require('express');
const pool = require('../db');
const v = require('../validar');
const { hoy } = require('../fechas');

const router = express.Router();

function leerCliente(body) {
  return {
    nombre: v.texto(body.nombre, 'nombre', { requerido: true, max: 100 }),
    telefono: v.texto(body.telefono, 'telefono', { max: 30 }),
    direccion: v.texto(body.direccion, 'direccion', { max: 150 }),
    notas: v.texto(body.notas, 'notas', { max: 2000 }),
  };
}

// Columnas calculadas a partir de los turnos (los cancelados no cuentan):
// el último turno antes de hoy y el próximo turno programado desde hoy (incluido).
const ULTIMO_Y_PROXIMO = `
  MAX(CASE WHEN tu.estado <> 'cancelado' AND tu.fecha < ? THEN tu.fecha END) AS ultimo_turno,
  MIN(CASE WHEN tu.estado = 'programado' AND tu.fecha >= ? THEN tu.fecha END) AS proximo_turno`;

// GET /api/clientes?buscar=marta → lista, con búsqueda por nombre, teléfono o dirección
router.get('/', async (req, res) => {
  const buscar = v.texto(req.query.buscar, 'buscar', { max: 100 });
  const filtro = buscar ? 'WHERE c.nombre LIKE ? OR c.telefono LIKE ? OR c.direccion LIKE ?' : '';
  const patron = `%${buscar}%`;

  const [clientes] = await pool.query(
    `SELECT c.*, COUNT(DISTINCT t.id) AS cantidad_trabajos, ${ULTIMO_Y_PROXIMO}
       FROM clientes c
       LEFT JOIN trabajos t ON t.cliente_id = c.id
       LEFT JOIN turnos tu ON tu.trabajo_id = t.id
       ${filtro}
      GROUP BY c.id
      ORDER BY c.nombre`,
    [hoy(), hoy(), ...(buscar ? [patron, patron, patron] : [])]
  );
  res.json(clientes);
});

// GET /api/clientes/:id → el cliente con su historial de trabajos
router.get('/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const [[cliente]] = await pool.query('SELECT * FROM clientes WHERE id = ?', [id]);
  if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado' });

  const [trabajos] = await pool.query(
    `SELECT t.*, COUNT(CASE WHEN tu.estado <> 'cancelado' THEN tu.id END) AS cantidad_turnos, ${ULTIMO_Y_PROXIMO}
       FROM trabajos t
       LEFT JOIN turnos tu ON tu.trabajo_id = t.id
      WHERE t.cliente_id = ?
      GROUP BY t.id
      ORDER BY t.creado_en DESC, t.id DESC`,
    [hoy(), hoy(), id]
  );
  res.json({ ...cliente, trabajos });
});

// POST /api/clientes → crea un cliente
router.post('/', async (req, res) => {
  const c = leerCliente(req.body);
  const [resultado] = await pool.query(
    'INSERT INTO clientes (nombre, telefono, direccion, notas) VALUES (?, ?, ?, ?)',
    [c.nombre, c.telefono, c.direccion, c.notas]
  );
  res.status(201).json({ id: resultado.insertId, ...c });
});

// PUT /api/clientes/:id → modifica un cliente
router.put('/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const c = leerCliente(req.body);
  const [resultado] = await pool.query(
    'UPDATE clientes SET nombre = ?, telefono = ?, direccion = ?, notas = ? WHERE id = ?',
    [c.nombre, c.telefono, c.direccion, c.notas, id]
  );
  if (resultado.affectedRows === 0) return res.status(404).json({ error: 'Cliente no encontrado' });
  res.json({ id, ...c });
});

module.exports = router;
