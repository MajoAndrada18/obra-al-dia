// Archivos subidos (fotos de trabajos y logo): se guardan en una carpeta del servidor,
// fuera de public/, así solo se pueden ver con sesión.
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');

const CARPETA = path.resolve(process.env.FOTOS_DIR || path.join(__dirname, '..', 'fotos'));

// Los nombres los genera el servidor al azar: nunca se usa un nombre que venga del usuario
const NOMBRE_VALIDO = /^[a-f0-9]{32}\.(jpg|png)$/;

// Reconoce la imagen por sus primeros bytes, no por lo que diga el navegador
function tipoDeImagen(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  return null;
}

async function guardar(buffer, extension) {
  const nombre = `${crypto.randomBytes(16).toString('hex')}.${extension}`;
  await fs.mkdir(CARPETA, { recursive: true });
  await fs.writeFile(path.join(CARPETA, nombre), buffer);
  return nombre;
}

// La ruta completa de un archivo, o null si el nombre no es uno generado por guardar()
function ruta(nombre) {
  return NOMBRE_VALIDO.test(nombre || '') ? path.join(CARPETA, nombre) : null;
}

async function borrar(nombre) {
  const completa = ruta(nombre);
  if (completa) await fs.unlink(completa).catch(() => {});
}

module.exports = { tipoDeImagen, guardar, ruta, borrar };
