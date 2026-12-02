require('dotenv').config({ quiet: true });
const path = require('path');
const express = require('express');
const pool = require('./db');
const auth = require('./auth');
const authRouter = require('./routes/auth');
const clientesRouter = require('./routes/clientes');
const trabajosRouter = require('./routes/trabajos');
const turnosRouter = require('./routes/turnos');

const app = express();
app.use(express.json());

// La agenda solo se muestra con sesión; si no, se manda al login.
// Y si ya ingresó, el login lo lleva directo a la agenda.
app.get(['/', '/index.html'], async (req, res, next) => {
  if (await auth.buscarSesion(auth.leerToken(req))) return next();
  res.redirect('/login.html');
});
app.get('/login.html', async (req, res, next) => {
  if (await auth.buscarSesion(auth.leerToken(req))) return res.redirect('/');
  next();
});
app.use(express.static(path.join(__dirname, '..', 'public')));

// Rutas de la API. Ingresar y salir son libres; el resto pide sesión.
app.use('/api/auth', authRouter);
app.use('/api/clientes', auth.requiereLogin, clientesRouter);
app.use('/api/trabajos', auth.requiereLogin, trabajosRouter);
app.use('/api/turnos', auth.requiereLogin, turnosRouter);

// Para probar rápido que el servidor y la base andan
app.get('/api/salud', async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true, base: 'conectada' });
});

// Ruta que no existe
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// Errores. Express 5 manda acá también los errores de las funciones async,
// así que no hace falta un try/catch en cada ruta.
app.use((err, req, res, next) => {
  // Errores esperables: datos inválidos (validar.js) o un JSON mal escrito en el body
  if (err.status && err.status < 500) {
    return res.status(err.status).json({ error: err.status === 400 && err.type === 'entity.parse.failed' ? 'El JSON enviado no es válido' : err.message });
  }
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Obra al día corriendo en http://localhost:${PORT}`);
});
