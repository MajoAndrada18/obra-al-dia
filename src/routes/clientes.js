const express = require('express');
const pool = require('../db');
const v = require('../validar');

const router = express.Router();

function leerCliente(body) {
  return {
    nombre: v.texto(body.nombre, 'nombre', { requerido: true, max: 100 }),
    telefono: v.texto(body.telefono, 'telefono', { max: 30 }),
    direccion: v.texto(body.direccion, 'direccion', { max: 150 }),
    notas: v.texto(body.notas, 'notas', { max: 2000 }),
  };
}

// GET /api/clientes?buscar=marta → lista (con búsqueda por nombre o teléfono)
router.get('/', async (req, res) => {
  const buscar = v.texto(req.query.buscar, 'buscar', { max: 100 });
  const [clientes] = buscar
    ? await pool.query(
        'SELECT * FROM clientes WHERE nombre LIKE ? OR telefono LIKE ? ORDER BY nombre',
        [`%${buscar}%`, `%${buscar}%`]
      )
    : await pool.query('SELECT * FROM clientes ORDER BY nombre');
  res.json(clientes);
});

// GET /api/clientes/:id → el cliente con su historial de trabajos
router.get('/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const [[cliente]] = await pool.query('SELECT * FROM clientes WHERE id = ?', [id]);
  if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado' });

  const [trabajos] = await pool.query(
    `SELECT t.*, COUNT(tu.id) AS cantidad_turnos, MAX(tu.fecha) AS ultimo_turno
       FROM trabajos t
       LEFT JOIN turnos tu ON tu.trabajo_id = t.id AND tu.estado <> 'cancelado'
      WHERE t.cliente_id = ?
      GROUP BY t.id
      ORDER BY t.creado_en DESC`,
    [id]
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
