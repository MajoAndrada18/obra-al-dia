require('dotenv').config({ quiet: true });
const path = require('path');
const express = require('express');
const pool = require('./db');
const auth = require('./auth');
const authRouter = require('./routes/auth');
const clientesRouter = require('./routes/clientes');
const trabajosRouter = require('./routes/trabajos');
const turnosRouter = require('./routes/turnos');
const materialesRouter = require('./routes/materiales');
const fotosRouter = require('./routes/fotos');
const presupuestosRouter = require('./routes/presupuestos');
const { router: configuracionRouter } = require('./routes/configuracion');
const cobrosRouter = require('./routes/cobros');

const app = express();
app.use(express.json());

// Las páginas solo se muestran con sesión; si no, se manda al login.
// Y si ya ingresó, el login lo lleva directo al inicio.
// Se considera página todo lo que termina en "/" (una carpeta: se sirve su index.html) o en ".html",
// sin importar mayúsculas: en Windows "/INDEX.HTML" o "//" también entregarían una página.
app.use(async (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const esPagina = req.path.endsWith('/') || /\.html?$/i.test(req.path);
  if (!esPagina) return next();

  const conSesion = Boolean(await auth.buscarSesion(auth.leerToken(req)));
  if (path.basename(req.path).toLowerCase() === 'login.html') return conSesion ? res.redirect('/') : next();
  if (!conSesion) return res.redirect('/login.html');
  next();
});
app.use(express.static(path.join(__dirname, '..', 'public')));

// Rutas de la API. Ingresar y salir son libres; el resto pide sesión.
app.use('/api/auth', authRouter);
app.use('/api/clientes', auth.requiereLogin, clientesRouter);
app.use('/api/trabajos', auth.requiereLogin, trabajosRouter);
app.use('/api/turnos', auth.requiereLogin, turnosRouter);
app.use('/api/materiales', auth.requiereLogin, materialesRouter);
app.use('/api/fotos', auth.requiereLogin, fotosRouter);
app.use('/api/presupuestos', auth.requiereLogin, presupuestosRouter);
app.use('/api/configuracion', auth.requiereLogin, configuracionRouter);
app.use('/api/cobros', auth.requiereLogin, cobrosRouter);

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
    const mensajes = {
      'entity.parse.failed': 'El JSON enviado no es válido',
      'entity.too.large': 'El archivo es demasiado grande',
    };
    return res.status(err.status).json({ error: mensajes[err.type] || err.message });
  }
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Obra al día corriendo en http://localhost:${PORT}`);
});
