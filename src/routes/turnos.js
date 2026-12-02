const express = require('express');
const pool = require('../db');
const v = require('../validar');
const { hoy } = require('../fechas');

const router = express.Router();
const ESTADOS = ['programado', 'realizado', 'cancelado'];

function leerTurno(body) {
  const turno = {
    trabajo_id: v.entero(body.trabajo_id, 'trabajo_id', { requerido: true, min: 1 }),
    fecha: v.fecha(body.fecha, 'fecha', { requerido: true }),
    hora_inicio: v.hora(body.hora_inicio, 'hora_inicio', { requerido: true }),
    duracion_min: v.entero(body.duracion_min, 'duracion_min', { requerido: true, min: 30, max: 720 }),
    estado: v.opcion(body.estado, 'estado', ESTADOS) || 'programado',
    notas: v.texto(body.notas, 'notas', { max: 2000 }),
    horas_reales: v.decimal(body.horas_reales, 'horas_reales', { min: 0.25, max: 24 }),
  };
  // Las horas reales solo tienen sentido en un turno realizado
  if (turno.estado !== 'realizado') turno.horas_reales = null;

  // El turno tiene que terminar el mismo día (a las 00:00 como mucho).
  // Si pasara la medianoche, el control de superposición no lo vería chocar con los turnos del día siguiente.
  const [h, m] = turno.hora_inicio.split(':').map(Number);
  if (h * 60 + m + turno.duracion_min > 24 * 60) {
    throw new v.ErrorValidacion('El turno tiene que terminar antes de la medianoche. Si sigue al otro día, cargá dos turnos');
  }
  return turno;
}

// Busca un turno activo que se superponga con el horario pedido.
// Dos turnos se pisan si uno empieza antes de que el otro termine, y viceversa.
// excluirId sirve al modificar un turno, para no compararlo consigo mismo.
async function buscarSuperposicion({ fecha, hora_inicio, duracion_min }, excluirId = 0) {
  const [[choque]] = await pool.query(
    `SELECT tu.id, tu.fecha, tu.hora_inicio, tu.hora_fin, t.titulo, c.nombre AS cliente_nombre
       FROM turnos tu
       JOIN trabajos t ON t.id = tu.trabajo_id
       JOIN clientes c ON c.id = t.cliente_id
      WHERE tu.fecha = ?
        AND tu.estado <> 'cancelado'
        AND tu.id <> ?
        AND tu.hora_inicio < ADDTIME(?, SEC_TO_TIME(? * 60))
        AND tu.hora_fin > ?
      LIMIT 1`,
    [fecha, excluirId, hora_inicio, duracion_min, hora_inicio]
  );
  return choque || null;
}

function respuestaChoque(res, choque) {
  return res.status(409).json({
    error: `Se superpone con otro turno: ${choque.titulo} (${choque.cliente_nombre}), `
      + `de ${choque.hora_inicio.slice(0, 5)} a ${choque.hora_fin.slice(0, 5)}`,
    turno_en_conflicto: choque,
  });
}

async function existeTrabajo(id) {
  const [[fila]] = await pool.query('SELECT id FROM trabajos WHERE id = ?', [id]);
  return Boolean(fila);
}

// GET /api/turnos?desde=2026-12-01&hasta=2026-12-07 → la agenda de esos días
// Sin fechas, devuelve los turnos de hoy.
router.get('/', async (req, res) => {
  const desde = v.fecha(req.query.desde, 'desde') || hoy();
  const hasta = v.fecha(req.query.hasta, 'hasta') || desde;
  if (hasta < desde) return res.status(400).json({ error: '"hasta" no puede ser anterior a "desde"' });

  const [turnos] = await pool.query(
    `SELECT tu.*, t.titulo, t.estado AS trabajo_estado,
            c.id AS cliente_id, c.nombre AS cliente_nombre, c.telefono AS cliente_telefono,
            COALESCE(t.direccion, c.direccion) AS direccion
       FROM turnos tu
       JOIN trabajos t ON t.id = tu.trabajo_id
       JOIN clientes c ON c.id = t.cliente_id
      WHERE tu.fecha BETWEEN ? AND ?
      ORDER BY tu.fecha, tu.hora_inicio`,
    [desde, hasta]
  );
  res.json(turnos);
});

// POST /api/turnos → agenda un turno, si no se pisa con otro
router.post('/', async (req, res) => {
  const t = leerTurno(req.body);
  if (!(await existeTrabajo(t.trabajo_id))) return res.status(400).json({ error: 'El trabajo no existe' });

  if (t.estado !== 'cancelado') {
    const choque = await buscarSuperposicion(t);
    if (choque) return respuestaChoque(res, choque);
  }

  const [resultado] = await pool.query(
    `INSERT INTO turnos (trabajo_id, fecha, hora_inicio, duracion_min, estado, notas, horas_reales)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [t.trabajo_id, t.fecha, t.hora_inicio, t.duracion_min, t.estado, t.notas, t.horas_reales]
  );
  const [[turno]] = await pool.query('SELECT * FROM turnos WHERE id = ?', [resultado.insertId]);
  res.status(201).json(turno);
});

// PUT /api/turnos/:id → modifica un turno (reprogramar, marcar realizado o cancelado)
router.put('/:id', async (req, res) => {
  const id = v.entero(req.params.id, 'id', { requerido: true, min: 1 });
  const t = leerTurno(req.body);
  if (!(await existeTrabajo(t.trabajo_id))) return res.status(400).json({ error: 'El trabajo no existe' });

  if (t.estado !== 'cancelado') {
    const choque = await buscarSuperposicion(t, id);
    if (choque) return respuestaChoque(res, choque);
  }

  const [resultado] = await pool.query(
    `UPDATE turnos SET trabajo_id = ?, fecha = ?, hora_inicio = ?, duracion_min = ?, estado = ?, notas = ?,
                       horas_reales = ?
      WHERE id = ?`,
    [t.trabajo_id, t.fecha, t.hora_inicio, t.duracion_min, t.estado, t.notas, t.horas_reales, id]
  );
  if (resultado.affectedRows === 0) return res.status(404).json({ error: 'Turno no encontrado' });
  const [[turno]] = await pool.query('SELECT * FROM turnos WHERE id = ?', [id]);
  res.json(turno);
});

module.exports = router;
