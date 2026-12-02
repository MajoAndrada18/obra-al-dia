// Fotos de los trabajos.
// El navegador achica la foto y la manda como JPEG "crudo" (sin formulario multipart),
// así no hace falta ninguna librería para recibir archivos.
const express = require('express');
const pool = require('../db');
const v = require('../validar');
const archivos = require('../archivos');

const router = express.Router();

async function buscarFoto(id) {
  const [[foto]] = await pool.query('SELECT * FROM fotos WHERE id = ?', [id]);
  return foto || null;
}

// POST /api/fotos?trabajo_id=1&descripcion=Tablero%20antes  (cuerpo: la imagen JPEG)
router.post('/', express.raw({ type: 'image/jpeg', limit: '3mb' }), async (req, res) => {
  const trabajoId = v.entero(req.query.trabajo_id, 'trabajo_id', { requerido: true, min: 1 });
  const descripcion = v.texto(req.query.descripcion, 'descripcion', { max: 150 });

  // Se revisa que de verdad sea un JPEG, no solo que lo diga
  if (archivos.tipoDeImagen(req.body) !== 'jpg') {
    return res.status(400).json({ error: 'La foto tiene que ser una imagen JPEG' });
  }

  const [[trabajo]] = await pool.query('SELECT id FROM trabajos WHERE id = ?', [trabajoId]);
  if (!trabajo) return res.status(400).json({ error: 'El trabajo no existe' });

  const archivo = await archivos.guardar(req.body, 'jpg');
  try {
    const [resultado] = await pool.query(
      'INSERT INTO fotos (trabajo_id, archivo, descripcion) VALUES (?, ?, ?)',
      [trabajoId, archivo, descripcion]
    );
    res.status(201).json({ id: resultado.insertId, trabajo_id: trabajoId, descripcion });
  } catch (error) {
    await archivos.borrar(archivo); // no dejar archivos huérfanos
    throw error;
  }
});

// GET /api/fotos/:id/imagen → el archivo de la foto
router.get('/:id/imagen', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const foto = await buscarFoto(id);
  const ruta = foto && archivos.ruta(foto.archivo);
  if (!ruta) return res.status(404).json({ error: 'Foto no encontrada' });
  // Las fotos no cambian nunca (al reemplazar se crea otra), así que el navegador las puede guardar
  res.set('Cache-Control', 'private, max-age=31536000, immutable');
  res.sendFile(ruta, (error) => {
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
  await archivos.borrar(foto.archivo);
  res.json({ ok: true });
});

module.exports = router;
