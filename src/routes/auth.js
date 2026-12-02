const express = require('express');
const pool = require('../db');
const v = require('../validar');
const auth = require('../auth');

const router = express.Router();

// ---------- Freno a los intentos fallidos ----------
// Después de 5 contraseñas mal desde la misma conexión, hay que esperar 15 minutos.
// Así nadie puede probar miles de contraseñas. Se guarda en memoria: se reinicia con el servidor.
const MAX_FALLOS = 5;
const ESPERA_MS = 15 * 60 * 1000;
const fallos = new Map(); // ip → { cantidad, hasta }

function bloqueado(ip) {
  const f = fallos.get(ip);
  if (!f) return 0;
  if (f.hasta && f.hasta > Date.now()) return Math.ceil((f.hasta - Date.now()) / 60000);
  if (f.hasta) fallos.delete(ip); // ya pasó la espera
  return 0;
}

function anotarFallo(ip) {
  const f = fallos.get(ip) || { cantidad: 0, hasta: 0 };
  f.cantidad += 1;
  if (f.cantidad >= MAX_FALLOS) f.hasta = Date.now() + ESPERA_MS;
  fallos.set(ip, f);
}

// POST /api/auth/ingresar → { usuario, password }
router.post('/ingresar', async (req, res) => {
  const minutos = bloqueado(req.ip);
  if (minutos) {
    return res.status(429).json({ error: `Demasiados intentos. Probá de nuevo en ${minutos} minuto${minutos > 1 ? 's' : ''}` });
  }

  const usuario = v.texto(req.body?.usuario, 'usuario', { requerido: true, max: 50 }).toLowerCase();
  const password = v.texto(req.body?.password, 'password', { requerido: true, max: 200 });

  const [[fila]] = await pool.query('SELECT id, usuario, nombre, password_hash FROM usuarios WHERE usuario = ?', [usuario]);
  // Si el usuario no existe, igual se compara contra un hash de relleno (ver auth.js)
  const ok = await auth.verificarPassword(password, fila ? fila.password_hash : await auth.hashDeRelleno);

  if (!fila || !ok) {
    anotarFallo(req.ip);
    // El mismo mensaje en los dos casos, para no revelar si el usuario existe
    return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
  }

  fallos.delete(req.ip);
  const token = await auth.crearSesion(fila.id);
  auth.ponerCookie(res, token);
  res.json({ id: fila.id, usuario: fila.usuario, nombre: fila.nombre });
});

// POST /api/auth/salir → cierra la sesión de este dispositivo
router.post('/salir', async (req, res) => {
  await auth.borrarSesion(auth.leerToken(req));
  auth.borrarCookie(res);
  res.json({ ok: true });
});

// GET /api/auth/yo → quién está conectado (401 si nadie)
router.get('/yo', auth.requiereLogin, (req, res) => {
  res.json(req.usuario);
});

module.exports = router;
