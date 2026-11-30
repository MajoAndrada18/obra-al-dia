const express = require('express');
const pool = require('../db');

const router = express.Router();

// GET /api/servicios → lista los servicios activos
router.get('/', async (req, res) => {
  const [servicios] = await pool.query(
    'SELECT id, nombre, duracion_min, precio FROM servicios WHERE activo = TRUE ORDER BY nombre'
  );
  res.json(servicios);
});

module.exports = router;
