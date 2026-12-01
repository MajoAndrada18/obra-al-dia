require('dotenv').config({ quiet: true });
const path = require('path');
const express = require('express');
const pool = require('./db');
const serviciosRouter = require('./routes/servicios');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// Rutas de la API
app.use('/api/servicios', serviciosRouter);

// Para probar rápido que el servidor y la base andan
app.get('/api/salud', async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true, base: 'conectada' });
});

// Ruta que no existe
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// Errores no controlados. Express 5 manda acá también los errores de las funciones async,
// así que no hace falta un try/catch en cada ruta.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Obra al día corriendo en http://localhost:${PORT}`);
});
