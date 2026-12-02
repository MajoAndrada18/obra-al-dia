// Login: contraseñas cifradas y sesiones guardadas en la base.
// Todo con el módulo crypto de Node, sin librerías extra.
const crypto = require('crypto');
const { promisify } = require('util');
const pool = require('./db');

const scrypt = promisify(crypto.scrypt);

const COOKIE = 'sesion';
const DIAS_SESION = 30; // así no tiene que ingresar cada vez que abre la app en el celular

// ---------- Contraseñas ----------
// Se guarda "scrypt$sal$hash". La sal es distinta para cada contraseña,
// así dos contraseñas iguales no quedan iguales en la base.

async function cifrarPassword(password) {
  const sal = crypto.randomBytes(16).toString('hex');
  const hash = await scrypt(password, sal, 64);
  return `scrypt$${sal}$${hash.toString('hex')}`;
}

async function verificarPassword(password, guardado) {
  const [tipo, sal, hashGuardado] = String(guardado).split('$');
  if (tipo !== 'scrypt' || !sal || !hashGuardado) return false;
  const esperado = Buffer.from(hashGuardado, 'hex');
  const hash = await scrypt(password, sal, esperado.length);
  // timingSafeEqual compara en tiempo constante, para no dar pistas por lo que tarda
  return crypto.timingSafeEqual(hash, esperado);
}

// Un hash válido para comparar cuando el usuario no existe: así la respuesta tarda lo mismo
// y no se puede averiguar qué usuarios existen midiendo el tiempo.
const hashDeRelleno = cifrarPassword(crypto.randomBytes(16).toString('hex'));

// ---------- Sesiones ----------

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

async function crearSesion(usuarioId) {
  const token = crypto.randomBytes(32).toString('hex');
  // De paso, se borran las sesiones vencidas
  await pool.query('DELETE FROM sesiones WHERE expira_en < NOW()');
  await pool.query(
    'INSERT INTO sesiones (token_hash, usuario_id, expira_en) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))',
    [hashToken(token), usuarioId, DIAS_SESION]
  );
  return token;
}

async function buscarSesion(token) {
  if (!token) return null;
  const [[usuario]] = await pool.query(
    `SELECT u.id, u.usuario, u.nombre
       FROM sesiones s
       JOIN usuarios u ON u.id = s.usuario_id
      WHERE s.token_hash = ? AND s.expira_en > NOW()`,
    [hashToken(token)]
  );
  return usuario || null;
}

async function borrarSesion(token) {
  if (token) await pool.query('DELETE FROM sesiones WHERE token_hash = ?', [hashToken(token)]);
}

// ---------- Cookie ----------

function leerToken(req) {
  const cookies = req.headers.cookie || '';
  for (const parte of cookies.split(';')) {
    const [nombre, ...valor] = parte.trim().split('=');
    if (nombre === COOKIE) return decodeURIComponent(valor.join('='));
  }
  return null;
}

// HttpOnly: el JavaScript de la página no puede leerla (protege si alguien inyecta código).
// SameSite=Lax: otra página no puede mandar pedidos con esta cookie.
// Secure: en producción (con https) solo viaja cifrada.
function opcionesCookie(maxAgeSegundos) {
  const partes = [`Path=/`, 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSegundos}`];
  if (process.env.NODE_ENV === 'production') partes.push('Secure');
  return partes.join('; ');
}

function ponerCookie(res, token) {
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; ${opcionesCookie(DIAS_SESION * 24 * 60 * 60)}`);
}

function borrarCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; ${opcionesCookie(0)}`);
}

// ---------- Middleware ----------

// Deja pasar solo si hay una sesión válida, y guarda el usuario en req.usuario
async function requiereLogin(req, res, next) {
  const usuario = await buscarSesion(leerToken(req));
  if (!usuario) return res.status(401).json({ error: 'Tenés que ingresar' });
  req.usuario = usuario;
  next();
}

module.exports = {
  cifrarPassword,
  verificarPassword,
  hashDeRelleno,
  crearSesion,
  buscarSesion,
  borrarSesion,
  leerToken,
  ponerCookie,
  borrarCookie,
  requiereLogin,
};
