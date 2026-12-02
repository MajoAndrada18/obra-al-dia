// Cálculo de los totales de un presupuesto. Lo usan la API y el PDF, para que siempre den igual.
// Se cuenta en centavos (números enteros) para evitar errores de redondeo con decimales:
// en JavaScript, 0.1 + 0.2 da 0.30000000000000004.

const IVA = 0.21;

const aCentavos = (pesos) => Math.round(Number(pesos) * 100);
const aPesos = (centavos) => centavos / 100;

// Subtotal de un renglón en centavos (0 si todavía no tiene precio)
function subtotalItem(item) {
  if (item.precio_unitario === null || item.precio_unitario === undefined) return 0;
  return Math.round(Number(item.cantidad) * aCentavos(item.precio_unitario));
}

function calcularTotales({ items, descuento_tipo, descuento_valor, con_iva }) {
  const suma = (tipo) => items.filter((i) => i.tipo === tipo).reduce((total, i) => total + subtotalItem(i), 0);
  const materiales = suma('material');
  const manoObra = suma('mano_obra');
  const subtotal = materiales + manoObra;

  let descuento = 0;
  if (descuento_tipo === 'porcentaje' && descuento_valor) {
    descuento = Math.round((subtotal * Number(descuento_valor)) / 100);
  } else if (descuento_tipo === 'monto' && descuento_valor) {
    descuento = Math.min(aCentavos(descuento_valor), subtotal); // nunca más que el subtotal
  }

  const neto = subtotal - descuento;
  const iva = con_iva ? Math.round(neto * IVA) : 0;

  return {
    materiales: aPesos(materiales),
    mano_obra: aPesos(manoObra),
    subtotal: aPesos(subtotal),
    descuento: aPesos(descuento),
    iva: aPesos(iva),
    total: aPesos(neto + iva),
    items_sin_precio: items.filter((i) => i.precio_unitario === null || i.precio_unitario === undefined).length,
  };
}

module.exports = { calcularTotales, subtotalItem, aPesos, IVA };
