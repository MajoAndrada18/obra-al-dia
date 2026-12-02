// Datos del electricista que salen en los presupuestos (una sola fila, id = 1)
const express = require('express');
const pool = require('../db');
const v = require('../validar');
const archivos = require('../archivos');

const router = express.Router();

async function leerConfiguracion() {
  // Si por algún motivo no existe la fila, se crea con los valores por defecto
  await pool.query('INSERT IGNORE INTO configuracion (id) VALUES (1)');
  const [[config]] = await pool.query('SELECT * FROM configuracion WHERE id = 1');
  return { ...config, cobra_iva: Boolean(config.cobra_iva), tiene_logo: Boolean(config.logo_archivo) };
}

// GET /api/configuracion
router.get('/', async (req, res) => {
  const { logo_archivo, ultimo_recibo, ...config } = await leerConfiguracion();
  res.json(config);
});

// PUT /api/configuracion
router.put('/', async (req, res) => {
  const b = req.body;
  const datos = {
    nombre: v.texto(b.nombre, 'nombre', { max: 120 }),
    telefono: v.texto(b.telefono, 'telefono', { max: 30 }),
    email: v.texto(b.email, 'email', { max: 120 }),
    matricula: v.texto(b.matricula, 'matricula', { max: 50 }),
    cuit: v.texto(b.cuit, 'cuit', { max: 20 }),
    validez_dias: v.entero(b.validez_dias, 'validez_dias', { requerido: true, min: 1, max: 365 }),
    forma_pago_defecto: v.texto(b.forma_pago_defecto, 'forma_pago_defecto', { max: 500 }),
    notas_defecto: v.texto(b.notas_defecto, 'notas_defecto', { max: 1000 }),
    cobra_iva: Boolean(b.cobra_iva),
  };
  if (datos.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email)) {
    throw new v.ErrorValidacion('El email no parece válido');
  }
  await leerConfiguracion(); // asegura que exista la fila
  await pool.query(
    `UPDATE configuracion SET nombre = ?, telefono = ?, email = ?, matricula = ?, cuit = ?,
            validez_dias = ?, forma_pago_defecto = ?, notas_defecto = ?, cobra_iva = ?
      WHERE id = 1`,
    [datos.nombre, datos.telefono, datos.email, datos.matricula, datos.cuit,
      datos.validez_dias, datos.forma_pago_defecto, datos.notas_defecto, datos.cobra_iva]
  );
  const { logo_archivo, ultimo_recibo, ...config } = await leerConfiguracion();
  res.json(config);
});

// POST /api/configuracion/logo (cuerpo: imagen PNG o JPEG, ya achicada por el navegador)
router.post('/logo', express.raw({ type: ['image/png', 'image/jpeg'], limit: '2mb' }), async (req, res) => {
  const tipo = archivos.tipoDeImagen(req.body);
  if (!tipo) return res.status(400).json({ error: 'El logo tiene que ser una imagen PNG o JPEG' });

  const anterior = (await leerConfiguracion()).logo_archivo;
  const nuevo = await archivos.guardar(req.body, tipo);
  await pool.query('UPDATE configuracion SET logo_archivo = ? WHERE id = 1', [nuevo]);
  await archivos.borrar(anterior);
  res.status(201).json({ tiene_logo: true });
});

// GET /api/configuracion/logo → la imagen del logo
router.get('/logo', async (req, res) => {
  const ruta = archivos.ruta((await leerConfiguracion()).logo_archivo);
  if (!ruta) return res.status(404).json({ error: 'No hay logo cargado' });
  res.set('Cache-Control', 'no-cache'); // el logo se puede cambiar: que el navegador pregunte siempre
  res.sendFile(ruta, (error) => {
    if (error && !res.headersSent) res.status(404).json({ error: 'No se encontró el archivo del logo' });
  });
});

// DELETE /api/configuracion/logo
router.delete('/logo', async (req, res) => {
  const anterior = (await leerConfiguracion()).logo_archivo;
  await pool.query('UPDATE configuracion SET logo_archivo = NULL WHERE id = 1');
  await archivos.borrar(anterior);
  res.json({ tiene_logo: false });
});

module.exports = { router, leerConfiguracion };
