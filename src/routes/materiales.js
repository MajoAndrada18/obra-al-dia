const express = require('express');
const pool = require('../db');
const v = require('../validar');

const router = express.Router();

function leerMaterial(body) {
  return {
    nombre: v.texto(body.nombre, 'nombre', { requerido: true, max: 120 }),
    cantidad: v.decimal(body.cantidad, 'cantidad', { requerido: true, min: 0.01, max: 99999999 }),
    unidad: v.texto(body.unidad, 'unidad', { max: 20 }),
    precio_unitario: v.decimal(body.precio_unitario, 'precio_unitario', { min: 0, max: 9999999999 }),
  };
}

// GET /api/materiales/frecuentes → los materiales que ya usó, para sugerirlos al cargar uno nuevo.
// Trae cada nombre una sola vez, con la última unidad y el último precio que usó.
// (La comparación de nombres no distingue mayúsculas ni tildes, por la intercalación de la base.)
router.get('/frecuentes', async (req, res) => {
  const [frecuentes] = await pool.query(
    `SELECT u.nombre, u.usos,
            (SELECT m.unidad FROM materiales m
              WHERE m.nombre = u.nombre AND m.unidad IS NOT NULL ORDER BY m.id DESC LIMIT 1) AS unidad,
            (SELECT m.precio_unitario FROM materiales m
              WHERE m.nombre = u.nombre AND m.precio_unitario IS NOT NULL ORDER BY m.id DESC LIMIT 1) AS precio_unitario
       FROM (SELECT MAX(nombre) AS nombre, COUNT(*) AS usos FROM materiales GROUP BY nombre) u
      ORDER BY u.usos DESC, u.nombre
      LIMIT 300`
  );
  for (const f of frecuentes) f.precio_unitario = f.precio_unitario === null ? null : Number(f.precio_unitario);
  res.json(frecuentes);
});

// POST /api/materiales → agrega un material a un trabajo ({ trabajo_id, nombre, cantidad, unidad, precio_unitario })
router.post('/', async (req, res) => {
  const trabajoId = v.entero(req.body.trabajo_id, 'trabajo_id', { requerido: true, min: 1 });
  const m = leerMaterial(req.body);
  const [[trabajo]] = await pool.query('SELECT id FROM trabajos WHERE id = ?', [trabajoId]);
  if (!trabajo) return res.status(400).json({ error: 'El trabajo no existe' });

  const [resultado] = await pool.query(
    'INSERT INTO materiales (trabajo_id, nombre, cantidad, unidad, precio_unitario) VALUES (?, ?, ?, ?, ?)',
    [trabajoId, m.nombre, m.cantidad, m.unidad, m.precio_unitario]
  );
  res.status(201).json({ id: resultado.insertId, trabajo_id: trabajoId, ...m });
});

// PUT /api/materiales/:id → corrige un material (por ejemplo, para completar el precio)
router.put('/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const m = leerMaterial(req.body);
  const [resultado] = await pool.query(
    'UPDATE materiales SET nombre = ?, cantidad = ?, unidad = ?, precio_unitario = ? WHERE id = ?',
    [m.nombre, m.cantidad, m.unidad, m.precio_unitario, id]
  );
  if (resultado.affectedRows === 0) return res.status(404).json({ error: 'Material no encontrado' });
  res.json({ id, ...m });
});

// DELETE /api/materiales/:id
router.delete('/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const [resultado] = await pool.query('DELETE FROM materiales WHERE id = ?', [id]);
  if (resultado.affectedRows === 0) return res.status(404).json({ error: 'Material no encontrado' });
  res.json({ ok: true });
});

module.exports = router;
