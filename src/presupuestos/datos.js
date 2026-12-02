// Lectura de presupuestos desde la base. La usan las rutas de presupuestos y las de cobros.
const pool = require('../db');
const { hoy, sumarDias } = require('../fechas');
const { calcularTotales } = require('./calculo');

const num = (valor) => (valor === null || valor === undefined ? null : Number(valor));

// Agrega lo que se calcula: totales, fecha de vencimiento y si está vencido
function completar(p) {
  p.vence_el = sumarDias(p.fecha, p.validez_dias);
  p.estado_actual = p.estado === 'enviado' && p.vence_el < hoy() ? 'vencido' : p.estado;
  if (p.items) p.totales = calcularTotales(p);
  return p;
}

// Trae un presupuesto con su trabajo, cliente, renglones y totales
async function cargarPresupuesto(id, conexion = pool) {
  const [[p]] = await conexion.query(
    `SELECT p.*, t.titulo, t.descripcion AS trabajo_descripcion, t.cliente_id,
            COALESCE(t.direccion, c.direccion) AS direccion,
            c.nombre AS cliente_nombre, c.telefono AS cliente_telefono
       FROM presupuestos p
       JOIN trabajos t ON t.id = p.trabajo_id
       JOIN clientes c ON c.id = t.cliente_id
      WHERE p.id = ?`,
    [id]
  );
  if (!p) return null;

  const [items] = await conexion.query(
    'SELECT * FROM presupuesto_items WHERE presupuesto_id = ? ORDER BY orden, id',
    [id]
  );
  for (const i of items) {
    i.cantidad = num(i.cantidad);
    i.precio_unitario = num(i.precio_unitario);
  }
  p.descuento_valor = num(p.descuento_valor);
  p.con_iva = Boolean(p.con_iva);
  p.items = items;
  return completar(p);
}

module.exports = { cargarPresupuesto, completar };
