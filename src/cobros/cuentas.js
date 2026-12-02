// La cuenta de cada trabajo: cuánto hay que cobrar, cuánto se pagó y cuánto falta.
//
//   total a cobrar = presupuestos aceptados (o, si no hay, el monto cargado a mano) + adicionales
//   saldo          = total a cobrar - pagos
//
// Se cuenta en centavos para no arrastrar errores de redondeo.
const pool = require('../db');
const { cargarPresupuesto } = require('../presupuestos/datos');

const aCentavos = (pesos) => Math.round(Number(pesos) * 100);
const aPesos = (centavos) => centavos / 100;

// Cuentas de varios trabajos a la vez (o de todos si no se pasan ids). Devuelve un Map: trabajo_id → cuenta.
async function calcularCuentas(trabajoIds = null) {
  const filtro = trabajoIds ? 'WHERE t.id IN (?)' : '';
  const valores = trabajoIds ? [trabajoIds.length ? trabajoIds : [0]] : [];

  const [trabajos] = await pool.query(
    `SELECT t.id, t.titulo, t.estado, t.monto_manual, t.creado_en, t.cliente_id,
            c.nombre AS cliente_nombre, c.telefono AS cliente_telefono
       FROM trabajos t JOIN clientes c ON c.id = t.cliente_id ${filtro}`,
    valores
  );
  const ids = trabajos.map((t) => t.id);
  if (!ids.length) return new Map();

  const [[aceptados], [adicionales], [pagos]] = await Promise.all([
    pool.query("SELECT id, trabajo_id FROM presupuestos WHERE estado = 'aceptado' AND trabajo_id IN (?)", [ids]),
    pool.query(
      'SELECT trabajo_id, SUM(monto) AS suma, MIN(fecha) AS primera FROM adicionales WHERE trabajo_id IN (?) GROUP BY trabajo_id',
      [ids]
    ),
    pool.query(
      'SELECT trabajo_id, SUM(monto) AS suma, COUNT(*) AS cantidad, MAX(fecha) AS ultimo FROM pagos WHERE trabajo_id IN (?) GROUP BY trabajo_id',
      [ids]
    ),
  ]);

  // Los totales de los presupuestos se calculan con el mismo código que el PDF
  const presupuestos = await Promise.all(aceptados.map(({ id }) => cargarPresupuesto(id)));
  const porTrabajo = (lista) => new Map(lista.map((fila) => [fila.trabajo_id, fila]));
  const adicionalesDe = porTrabajo(adicionales);
  const pagosDe = porTrabajo(pagos);

  const cuentas = new Map();
  for (const t of trabajos) {
    const suyos = presupuestos.filter((p) => p.trabajo_id === t.id);
    const deTrabajo = suyos.reduce((suma, p) => suma + aCentavos(p.totales.total), 0);
    // El monto a mano solo cuenta si no hay presupuesto aceptado
    const manual = suyos.length || t.monto_manual === null ? 0 : aCentavos(t.monto_manual);
    const extra = aCentavos(adicionalesDe.get(t.id)?.suma || 0);
    const pagado = aCentavos(pagosDe.get(t.id)?.suma || 0);
    const total = deTrabajo + manual + extra;

    // Desde cuándo se debe: la fecha del presupuesto aceptado más viejo, o del primer adicional,
    // o (si solo hay monto a mano) la fecha en que se creó el trabajo
    const fechas = [...suyos.map((p) => p.fecha), adicionalesDe.get(t.id)?.primera].filter(Boolean);
    if (manual) fechas.push(t.creado_en.slice(0, 10));

    cuentas.set(t.id, {
      trabajo_id: t.id,
      titulo: t.titulo,
      estado_trabajo: t.estado,
      cliente_id: t.cliente_id,
      cliente_nombre: t.cliente_nombre,
      presupuestos: suyos.map((p) => ({ id: p.id, numero: p.numero, version: p.version, fecha: p.fecha, total: p.totales.total })),
      monto_manual: t.monto_manual === null ? null : Number(t.monto_manual),
      usa_monto_manual: Boolean(manual),
      adicionales: aPesos(extra),
      total: aPesos(total),
      pagado: aPesos(pagado),
      saldo: aPesos(total - pagado),
      cantidad_pagos: pagosDe.get(t.id)?.cantidad || 0,
      ultimo_pago: pagosDe.get(t.id)?.ultimo || null,
      debe_desde: fechas.sort()[0] || null,
    });
  }
  return cuentas;
}

async function cuentaDeTrabajo(trabajoId) {
  return (await calcularCuentas([trabajoId])).get(trabajoId) || null;
}

module.exports = { calcularCuentas, cuentaDeTrabajo, aCentavos, aPesos };
