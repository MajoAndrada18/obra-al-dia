// Obra al día: lo que te deben (trabajos con saldo pendiente)
// Usa las funciones de comun.js

// "hace 12 días", "hoy", "hace 2 meses"
function haceCuanto(fecha) {
  const dias = Math.round((aFecha(hoy()) - aFecha(fecha)) / 86400000);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'ayer';
  if (dias < 60) return `hace ${dias} días`;
  return `hace ${Math.round(dias / 30)} meses`;
}

function htmlCuenta(c, aFavor = false) {
  const detalle = [
    `Total ${formatoPlata(c.total)}`,
    `pagado ${formatoPlata(c.pagado)}`,
    c.ultimo_pago ? `último pago el ${fechaCorta(c.ultimo_pago)}` : 'sin pagos todavía',
  ].join(' · ');
  return `
    <a class="fila-cliente fila-deuda" href="trabajo.html?id=${c.trabajo_id}">
      <span class="fila-nombre">${esc(c.cliente_nombre)}</span>
      <span class="fila-dato">${esc(c.titulo)}</span>
      <span class="fila-dato">${detalle}</span>
      ${c.debe_desde && !aFavor ? `<span class="fila-actividad">Debe desde el ${fechaCorta(c.debe_desde)} (${haceCuanto(c.debe_desde)})</span>` : ''}
      <span class="fila-saldo ${aFavor ? 'saldo-favor-texto' : ''}">${formatoPlata(Math.abs(c.saldo))}</span>
    </a>`;
}

async function cargar() {
  try {
    const { total_adeudado: total, deudas, a_favor: aFavor } = await api('/cobros/deudas');
    $('#total-adeudado').innerHTML = deudas.length
      ? `<span class="total-adeudado-texto">Te deben</span>
         <span class="total-adeudado-valor">${formatoPlata(total)}</span>
         <span class="suave">entre ${deudas.length} trabajo${deudas.length > 1 ? 's' : ''}</span>`
      : '<span class="total-adeudado-valor saldo-cero-texto">Nadie te debe nada ✓</span>';

    $('#lista-deudas').innerHTML = deudas.length
      ? deudas.map((c) => htmlCuenta(c)).join('')
      : '<p class="vacio">No hay trabajos con saldo pendiente.</p>';

    $('#seccion-favor').hidden = !aFavor.length;
    $('#lista-favor').innerHTML = aFavor.map((c) => htmlCuenta(c, true)).join('');
  } catch (error) {
    $('#total-adeudado').innerHTML = `<p class="error">${esc(error.message)}</p>`;
  }
}

cargar();
