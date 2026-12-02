// Fotos de los trabajos.
// El navegador achica la foto y la manda como JPEG "crudo" (sin formulario multipart),
// así no hace falta ninguna librería para recibir archivos.
const express = require('express');
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const pool = require('../db');
const v = require('../validar');

const router = express.Router();

// Carpeta donde se guardan los archivos (fuera de public/, así solo se ven con sesión)
const CARPETA = path.resolve(process.env.FOTOS_DIR || path.join(__dirname, '..', '..', 'fotos'));
const NOMBRE_VALIDO = /^[a-f0-9]{32}\.jpg$/;

async function buscarFoto(id) {
  const [[foto]] = await pool.query('SELECT * FROM fotos WHERE id = ?', [id]);
  return foto || null;
}

// POST /api/fotos?trabajo_id=1&descripcion=Tablero%20antes  (cuerpo: la imagen JPEG)
router.post('/', express.raw({ type: 'image/jpeg', limit: '3mb' }), async (req, res) => {
  const trabajoId = v.entero(req.query.trabajo_id, 'trabajo_id', { requerido: true, min: 1 });
  const descripcion = v.texto(req.query.descripcion, 'descripcion', { max: 150 });

  // Se revisa que de verdad sea un JPEG (empieza con los bytes FF D8 FF), no solo que lo diga
  const imagen = req.body;
  if (!Buffer.isBuffer(imagen) || imagen.length < 3 || imagen[0] !== 0xff || imagen[1] !== 0xd8 || imagen[2] !== 0xff) {
    return res.status(400).json({ error: 'La foto tiene que ser una imagen JPEG' });
  }

  const [[trabajo]] = await pool.query('SELECT id FROM trabajos WHERE id = ?', [trabajoId]);
  if (!trabajo) return res.status(400).json({ error: 'El trabajo no existe' });

  // El nombre del archivo es al azar: no se usa nada que venga del usuario
  const archivo = `${crypto.randomBytes(16).toString('hex')}.jpg`;
  await fs.mkdir(CARPETA, { recursive: true });
  await fs.writeFile(path.join(CARPETA, archivo), imagen);

  try {
    const [resultado] = await pool.query(
      'INSERT INTO fotos (trabajo_id, archivo, descripcion) VALUES (?, ?, ?)',
      [trabajoId, archivo, descripcion]
    );
    res.status(201).json({ id: resultado.insertId, trabajo_id: trabajoId, descripcion });
  } catch (error) {
    await fs.unlink(path.join(CARPETA, archivo)).catch(() => {}); // no dejar archivos huérfanos
    throw error;
  }
});

// GET /api/fotos/:id/imagen → el archivo de la foto
router.get('/:id/imagen', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const foto = await buscarFoto(id);
  if (!foto || !NOMBRE_VALIDO.test(foto.archivo)) return res.status(404).json({ error: 'Foto no encontrada' });
  // Las fotos no cambian nunca (al reemplazar se crea otra), así que el navegador las puede guardar
  res.set('Cache-Control', 'private, max-age=31536000, immutable');
  res.sendFile(path.join(CARPETA, foto.archivo), (error) => {
    if (error && !res.headersSent) res.status(404).json({ error: 'No se encontró el archivo de la foto' });
  });
});

// PUT /api/fotos/:id → cambia la descripción
router.put('/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const descripcion = v.texto(req.body.descripcion, 'descripcion', { max: 150 });
  const [resultado] = await pool.query('UPDATE fotos SET descripcion = ? WHERE id = ?', [descripcion, id]);
  if (resultado.affectedRows === 0) return res.status(404).json({ error: 'Foto no encontrada' });
  res.json({ id, descripcion });
});

// DELETE /api/fotos/:id → borra la foto y su archivo
router.delete('/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const foto = await buscarFoto(id);
  if (!foto) return res.status(404).json({ error: 'Foto no encontrada' });
  await pool.query('DELETE FROM fotos WHERE id = ?', [id]);
  if (NOMBRE_VALIDO.test(foto.archivo)) {
    await fs.unlink(path.join(CARPETA, foto.archivo)).catch(() => {});
  }
  res.json({ ok: true });
});

module.exports = router;
