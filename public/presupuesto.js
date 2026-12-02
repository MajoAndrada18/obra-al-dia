// Obra al día: un presupuesto. Si es borrador se edita; si no, se ve y se comparte.
// Usa las funciones de comun.js

const presupuestoId = Number(new URLSearchParams(location.search).get('id'));

const estado = {
  p: null,            // el presupuesto como lo devuelve la API
  items: [],          // renglones mientras se editan (cantidades y precios como texto, tal cual se escriben)
  cond: {},           // fecha, validez, descuento y textos mientras se editan
  cambios: false,     // hay cambios sin guardar
  frecuentes: { material: [], mano_obra: [] },
  pdfParaCompartir: null,
};

const esBorrador = () => estado.p?.estado === 'borrador';
const TITULOS = { material: 'material', mano_obra: 'mano de obra' };

// ¿El navegador puede mandar archivos al menú de compartir? (celulares sí; la mayoría de las compus no)
const puedeCompartirArchivos = Boolean(
  navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] })
);

// ---------- Carga ----------

async function cargar() {
  if (!Number.isInteger(presupuestoId) || presupuestoId < 1) {
    $('#cabecera').innerHTML = '<p class="vacio">Falta indicar qué presupuesto mostrar.</p>';
    return;
  }
  try {
    usar(await api(`/presupuestos/${presupuestoId}`));
  } catch (error) {
    $('#cabecera').innerHTML = `<p class="vacio">${esc(error.message)}</p>`;
  }
}

// Toma un presupuesto que vino de la API y dibuja la pantalla
function usar(p) {
  estado.p = p;
  estado.items = p.items.map((i) => ({
    tipo: i.tipo,
    descripcion: i.descripcion,
    cantidad: formatoNumero(i.cantidad),
    unidad: i.unidad || '',
    precio: i.precio_unitario === null ? '' : formatoNumero(i.precio_unitario),
  }));
  estado.cond = {
    fecha: p.fecha,
    validez_dias: p.validez_dias,
    descuento_tipo: p.descuento_tipo || '',
    descuento_valor: p.descuento_valor === null ? '' : formatoNumero(p.descuento_valor),
    forma_pago: p.forma_pago || '',
    notas: p.notas || '',
  };
  estado.cambios = false;

  document.title = `Presupuesto ${numeroPresupuesto(p)} · Obra al día`;
  $('#volver').href = `trabajo.html?id=${p.trabajo_id}`;
  $('#volver').textContent = `‹ ${p.titulo}`;
  document.body.classList.toggle('modo-lectura', !esBorrador());
  for (const id of ['#acciones', '#seccion-material', '#seccion-mano_obra', '#seccion-condiciones', '#totales']) $(id).hidden = false;

  dibujarCabecera();
  dibujarAcciones();
  dibujarItems('material');
  dibujarItems('mano_obra');
  dibujarCondiciones();
  dibujarTotales();
}

async function cargarFrecuentes() {
  try {
    estado.frecuentes = await api('/presupuestos/frecuentes');
    for (const tipo of ['material', 'mano_obra']) {
      $(`#frecuentes-${tipo}`).innerHTML = estado.frecuentes[tipo]
        .map((f) => `<option value="${esc(f.descripcion)}"></option>`).join('');
    }
  } catch {
    // Si falla, simplemente no hay sugerencias
  }
}

// ---------- Cabecera y acciones ----------

function mensajeEstado(p) {
  switch (p.estado_actual) {
    case 'borrador': return 'Borrador: podés modificarlo todo. Cuando lo compartas, pasa a "Enviado".';
    case 'enviado': return `Enviado${p.enviado_en ? ` el ${fechaCorta(p.enviado_en.slice(0, 10))}` : ''}. Vence el ${fechaCorta(p.vence_el)}.`;
    case 'vencido': return `Venció el ${fechaCorta(p.vence_el)} sin respuesta. Si el cliente lo quiere ahora, conviene hacer una versión nueva con los precios al día.`;
    case 'aceptado': return '¡Aceptado por el cliente!';
    case 'rechazado': return 'Rechazado por el cliente.';
    case 'reemplazado': return 'Hay una versión más nueva de este presupuesto. Esta queda como registro de lo que se le mandó.';
    default: return '';
  }
}

function dibujarCabecera() {
  const p = estado.p;
  $('#cabecera').innerHTML = `
    <div class="ficha-cabecera">
      <h2>Presupuesto ${numeroPresupuesto(p)}</h2>
      <span class="etiqueta etiqueta-grande ${p.estado_actual}">${ESTADOS_PRESUPUESTO[p.estado_actual]}</span>
    </div>
    <dl class="ficha-datos">
      <dt>Cliente</dt><dd><a href="cliente.html?id=${p.cliente_id}">${esc(p.cliente_nombre)}</a></dd>
      <dt>Trabajo</dt><dd><a href="trabajo.html?id=${p.trabajo_id}">${esc(p.titulo)}</a></dd>
      ${esBorrador() ? '' : `<dt>Fecha</dt><dd>${fechaCorta(p.fecha)} · válido hasta el ${fechaCorta(p.vence_el)}</dd>`}
    </dl>
    <p class="mensaje-estado estado-${p.estado_actual}">${mensajeEstado(p)}</p>`;
}

function dibujarAcciones() {
  const actual = estado.p.estado_actual;
  const compartir = puedeCompartirArchivos ? '📤 Compartir PDF' : '⬇ Descargar PDF';
  const botones = [];

  if (actual === 'borrador') {
    botones.push(`<button class="btn" data-accion="guardar">Guardar</button>`);
    botones.push(`<button class="btn" data-accion="ver-pdf">Ver PDF</button>`);
    botones.push(`<button class="btn btn-principal" data-accion="compartir">${compartir}</button>`);
    botones.push(`<button class="btn btn-peligro" data-accion="borrar">Borrar borrador</button>`);
  } else {
    botones.push(`<button class="btn" data-accion="ver-pdf">Ver PDF</button>`);
    if (actual !== 'reemplazado') botones.push(`<button class="btn" data-accion="compartir">${compartir}</button>`);
    if (actual === 'enviado' || actual === 'vencido') {
      botones.push(`<button class="btn btn-ok" data-accion="estado" data-estado="aceptado">✓ Aceptado</button>`);
      botones.push(`<button class="btn btn-peligro" data-accion="estado" data-estado="rechazado">Rechazado</button>`);
    }
    if (actual === 'aceptado' || actual === 'rechazado') {
      botones.push(`<button class="btn" data-accion="estado" data-estado="enviado">Volver a "Enviado"</button>`);
    }
    if (actual !== 'reemplazado') {
      botones.push(`<button class="btn btn-principal" data-accion="version">Hacer cambios (versión nueva)</button>`);
    }
    if (actual === 'enviado' || actual === 'vencido') {
      botones.push(`<button class="btn btn-chico" data-accion="estado" data-estado="borrador" title="Si lo marcaste como enviado sin querer">No lo mandé: volver a borrador</button>`);
    }
  }
  $('#acciones').innerHTML = botones.join('');
}

$('#acciones').addEventListener('click', async (evento) => {
  const boton = evento.target.closest('button[data-accion]');
  if (!boton) return;
  boton.disabled = true;
  try {
    switch (boton.dataset.accion) {
      case 'guardar': await guardar(); avisar('Presupuesto guardado'); break;
      case 'ver-pdf': await verPDF(); break;
      case 'compartir': await compartir(); break;
      case 'borrar': await borrarBorrador(); break;
      case 'estado': await cambiarEstado(boton.dataset.estado); break;
      case 'version': await nuevaVersion(); break;
    }
  } catch (error) {
    avisar(error.message, true);
  } finally {
    boton.disabled = false;
  }
});

// ---------- Renglones ----------

function dibujarItems(tipo) {
  const contenedor = $(`#items-${tipo}`);
  const delTipo = estado.items.map((item, i) => ({ item, i })).filter(({ item }) => item.tipo === tipo);

  if (!delTipo.length) {
    contenedor.innerHTML = `<p class="suave">Sin ${TITULOS[tipo]}.</p>`;
    return;
  }

  if (!esBorrador()) {
    // Solo lectura: una lista simple
    contenedor.innerHTML = `<ul class="materiales">${delTipo.map(({ item }) => `
      <li class="material">
        <div class="material-texto">
          <strong>${esc(item.descripcion)}</strong>
          <span class="suave">${esc(item.cantidad)}${item.unidad ? ` ${esc(item.unidad)}` : ''} × ${formatoPlata(leerNumero(item.precio) ?? 0)}</span>
        </div>
        <div class="material-total">${formatoPlata(subtotal(item) / 100)}</div>
      </li>`).join('')}</ul>`;
    return;
  }

  contenedor.innerHTML = delTipo.map(({ item, i }) => `
    <div class="item" data-i="${i}">
      <input class="item-descripcion" data-campo="descripcion" value="${esc(item.descripcion)}"
             list="frecuentes-${tipo}" maxlength="200" placeholder="Descripción" aria-label="Descripción">
      <div class="item-numeros">
        <label>Cantidad <input data-campo="cantidad" value="${esc(item.cantidad)}" inputmode="decimal"></label>
        <label>Unidad <input data-campo="unidad" value="${esc(item.unidad)}" list="unidades" maxlength="20"></label>
        <label>Precio unit. <input data-campo="precio" value="${esc(item.precio)}" inputmode="decimal" placeholder="$"></label>
      </div>
      <div class="item-pie">
        <span class="item-subtotal">${textoSubtotal(item)}</span>
        <button type="button" class="btn btn-chico btn-peligro" data-quitar="${i}" aria-label="Quitar renglón">✕ Quitar</button>
      </div>
    </div>`).join('');
}

function textoSubtotal(item) {
  if (leerNumero(item.precio) === null) return '<span class="falta">Falta el precio</span>';
  const valor = subtotal(item);
  return Number.isNaN(valor) ? '<span class="falta">Revisá los números</span>' : formatoPlata(valor / 100);
}

// Al escribir en un renglón: se guarda en memoria y se recalculan los totales (sin redibujar, para no perder el foco)
for (const tipo of ['material', 'mano_obra']) {
  const contenedor = $(`#items-${tipo}`);

  contenedor.addEventListener('input', (evento) => {
    const fila = evento.target.closest('.item');
    if (!fila || !evento.target.dataset.campo) return;
    const item = estado.items[Number(fila.dataset.i)];
    item[evento.target.dataset.campo] = evento.target.value;
    fila.querySelector('.item-subtotal').innerHTML = textoSubtotal(item);
    marcarCambios();
  });

  // Al elegir una descripción frecuente, completa la unidad y el último precio (si están vacíos)
  contenedor.addEventListener('change', (evento) => {
    if (evento.target.dataset.campo !== 'descripcion') return;
    const fila = evento.target.closest('.item');
    const item = estado.items[Number(fila.dataset.i)];
    const clave = (texto) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
    const frecuente = estado.frecuentes[tipo].find((f) => clave(f.descripcion) === clave(item.descripcion));
    if (!frecuente) return;
    if (!item.unidad && frecuente.unidad) item.unidad = frecuente.unidad;
    if (!item.precio && frecuente.precio_unitario !== null) item.precio = formatoNumero(frecuente.precio_unitario);
    fila.querySelector('[data-campo="unidad"]').value = item.unidad;
    fila.querySelector('[data-campo="precio"]').value = item.precio;
    fila.querySelector('.item-subtotal').innerHTML = textoSubtotal(item);
    marcarCambios();
  });

  contenedor.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-quitar]');
    if (!boton) return;
    estado.items.splice(Number(boton.dataset.quitar), 1);
    dibujarItems('material');
    dibujarItems('mano_obra');
    marcarCambios();
  });
}

document.querySelectorAll('[data-agregar]').forEach((boton) => {
  boton.addEventListener('click', () => {
    const tipo = boton.dataset.agregar;
    estado.items.push({ tipo, descripcion: '', cantidad: '1', unidad: tipo === 'mano_obra' ? 'u' : '', precio: '' });
    dibujarItems(tipo);
    marcarCambios();
    const filas = $(`#items-${tipo}`).querySelectorAll('.item-descripcion');
    filas[filas.length - 1].focus();
  });
});

// ---------- Condiciones ----------

function dibujarCondiciones() {
  const c = estado.cond;
  const seccion = $('#seccion-condiciones');

  if (!esBorrador()) {
    const p = estado.p;
    seccion.innerHTML = `
      <h2 class="titulo-seccion">Condiciones</h2>
      <dl class="ficha-datos sin-relleno">
        <dt>Validez</dt><dd>${p.validez_dias} días (hasta el ${fechaCorta(p.vence_el)})</dd>
        ${p.forma_pago ? `<dt>Forma de pago</dt><dd class="turno-notas">${esc(p.forma_pago)}</dd>` : ''}
        ${p.notas ? `<dt>Notas</dt><dd class="turno-notas">${esc(p.notas)}</dd>` : ''}
      </dl>`;
    return;
  }

  seccion.innerHTML = `
    <h2 class="titulo-seccion">Condiciones</h2>
    <div class="fila">
      <label>Fecha <input type="date" data-cond="fecha" value="${esc(c.fecha)}" required></label>
      <label>Validez (días) <input type="number" data-cond="validez_dias" value="${esc(c.validez_dias)}" min="1" max="365" required></label>
    </div>
    <div class="fila">
      <label>Descuento
        <select data-cond="descuento_tipo">
          <option value="">Sin descuento</option>
          <option value="porcentaje" ${c.descuento_tipo === 'porcentaje' ? 'selected' : ''}>Porcentaje (%)</option>
          <option value="monto" ${c.descuento_tipo === 'monto' ? 'selected' : ''}>Monto fijo ($)</option>
        </select>
      </label>
      <label ${c.descuento_tipo ? '' : 'hidden'} id="campo-descuento">${c.descuento_tipo === 'monto' ? 'Monto ($)' : 'Porcentaje (%)'}
        <input data-cond="descuento_valor" value="${esc(c.descuento_valor)}" inputmode="decimal" placeholder="${c.descuento_tipo === 'monto' ? 'Ej: 5.000' : 'Ej: 10'}">
      </label>
    </div>
    <label>Forma de pago <textarea data-cond="forma_pago" rows="2" maxlength="500">${esc(c.forma_pago)}</textarea></label>
    <label>Notas <textarea data-cond="notas" rows="2" maxlength="1000">${esc(c.notas)}</textarea></label>`;
}

$('#seccion-condiciones').addEventListener('input', (evento) => {
  const campo = evento.target.dataset.cond;
  if (!campo) return;
  estado.cond[campo] = evento.target.value;
  if (campo === 'descuento_tipo') dibujarCondiciones(); // muestra u oculta el campo del valor
  marcarCambios();
});

// ---------- Totales ----------
// Mismo cálculo que el servidor (src/presupuestos/calculo.js), en centavos

const subtotal = (item) => {
  const cantidad = leerNumero(item.cantidad);
  const precio = leerNumero(item.precio);
  if (precio === null) return 0;
  return Math.round(cantidad * Math.round(precio * 100));
};

function totalesLocales() {
  const suma = (tipo) => estado.items.filter((i) => i.tipo === tipo).reduce((t, i) => t + subtotal(i), 0);
  const materiales = suma('material');
  const manoObra = suma('mano_obra');
  const sub = materiales + manoObra;
  const valor = leerNumero(estado.cond.descuento_valor) || 0;
  let descuento = 0;
  if (estado.cond.descuento_tipo === 'porcentaje') descuento = Math.round((sub * valor) / 100);
  if (estado.cond.descuento_tipo === 'monto') descuento = Math.min(Math.round(valor * 100), sub);
  const neto = sub - descuento;
  const iva = estado.p.con_iva ? Math.round(neto * 0.21) : 0;
  return {
    materiales: materiales / 100,
    mano_obra: manoObra / 100,
    subtotal: sub / 100,
    descuento: descuento / 100,
    iva: iva / 100,
    total: (neto + iva) / 100,
    items_sin_precio: estado.items.filter((i) => leerNumero(i.precio) === null).length,
  };
}

function dibujarTotales() {
  const t = esBorrador() ? totalesLocales() : estado.p.totales;
  const p = estado.p;
  const valido = Object.values(t).every((n) => !Number.isNaN(n));
  const filas = [
    ['Materiales', formatoPlata(t.materiales)],
    ['Mano de obra', formatoPlata(t.mano_obra)],
  ];
  if (t.descuento || t.iva) filas.push(['Subtotal', formatoPlata(t.subtotal)]);
  if (t.descuento) {
    const detalle = (esBorrador() ? estado.cond.descuento_tipo : p.descuento_tipo) === 'porcentaje'
      ? ` (${esBorrador() ? estado.cond.descuento_valor : formatoNumero(p.descuento_valor)} %)` : '';
    filas.push([`Descuento${detalle}`, `-${formatoPlata(t.descuento)}`]);
  }
  if (t.iva) filas.push(['IVA 21 %', formatoPlata(t.iva)]);

  $('#totales').innerHTML = `
    ${filas.map(([nombre, valor]) => `<div class="total-fila"><span>${nombre}</span><span>${valor}</span></div>`).join('')}
    <div class="total-fila total-final"><span>TOTAL</span><span>${valido ? formatoPlata(t.total) : '—'}</span></div>
    ${t.items_sin_precio ? `<p class="falta">Falta el precio en ${t.items_sin_precio} renglón${t.items_sin_precio > 1 ? 'es' : ''}: hace falta para enviarlo.</p>` : ''}
    ${!valido ? '<p class="falta">Hay cantidades o precios que no son números.</p>' : ''}`;
}

function marcarCambios() {
  estado.cambios = true;
  dibujarTotales();
}

// Aviso si se quiere salir de la página con cambios sin guardar
window.addEventListener('beforeunload', (evento) => {
  if (estado.cambios) evento.preventDefault();
});

// ---------- Guardar ----------

async function guardar() {
  if (!esBorrador()) return estado.p;

  // Los renglones totalmente vacíos (agregados y no usados) se descartan sin preguntar
  const items = estado.items.filter((i) => i.descripcion.trim() || i.precio.trim());
  const cuerpo = {
    fecha: estado.cond.fecha,
    validez_dias: estado.cond.validez_dias,
    forma_pago: estado.cond.forma_pago,
    notas: estado.cond.notas,
    descuento_tipo: estado.cond.descuento_tipo || null,
    descuento_valor: null,
    items: items.map((item) => {
      const nombre = item.descripcion.trim() || 'un renglón sin descripción';
      const cantidad = leerNumero(item.cantidad);
      const precio = leerNumero(item.precio);
      if (cantidad === null || Number.isNaN(cantidad)) throw new Error(`Revisá la cantidad de "${nombre}" (ej: 6 o 2,5)`);
      if (Number.isNaN(precio)) throw new Error(`Revisá el precio de "${nombre}" (ej: 15.000 o 1.250,50)`);
      return { tipo: item.tipo, descripcion: item.descripcion, cantidad, unidad: item.unidad, precio_unitario: precio };
    }),
  };
  if (cuerpo.descuento_tipo) {
    cuerpo.descuento_valor = leerNumero(estado.cond.descuento_valor);
    if (cuerpo.descuento_valor === null || Number.isNaN(cuerpo.descuento_valor)) throw new Error('Revisá el valor del descuento');
  }

  const p = await api(`/presupuestos/${presupuestoId}`, { method: 'PUT', body: cuerpo });
  usar(p);
  return p;
}

// ---------- PDF: ver, compartir y descargar ----------

const urlPDF = () => `/api/presupuestos/${presupuestoId}/pdf`;

async function verPDF() {
  // La pestaña se abre antes de esperar nada: si se abre después, el navegador la bloquea como "ventana emergente"
  const pestania = window.open('', '_blank');
  try {
    await guardar();
    if (pestania) pestania.location = urlPDF();
    else location.href = urlPDF();
  } catch (error) {
    pestania?.close();
    throw error;
  }
}

async function obtenerPDF() {
  const respuesta = await fetch(urlPDF());
  if (respuesta.status === 401) {
    location.replace('/login.html');
    throw new Error('Tenés que ingresar de nuevo');
  }
  if (!respuesta.ok) throw new Error('No se pudo generar el PDF');
  const nombre = /filename="([^"]+)"/.exec(respuesta.headers.get('Content-Disposition') || '')?.[1] || 'Presupuesto.pdf';
  return new File([await respuesta.blob()], nombre, { type: 'application/pdf' });
}

function descargar(archivo) {
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = archivo.name;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function compartir() {
  if (esBorrador()) {
    const p = await guardar();
    if (!p.items.length) throw new Error('El presupuesto no tiene renglones');
    const faltan = p.totales.items_sin_precio;
    if (faltan) throw new Error(`Falta el precio en ${faltan} renglón${faltan > 1 ? 'es' : ''}`);
  }
  const archivo = await obtenerPDF();

  if (!puedeCompartirArchivos) {
    descargar(archivo);
    if (esBorrador() && confirm('PDF descargado. ¿Se lo vas a mandar ahora al cliente? Si es así, lo marcamos como "Enviado".')) {
      await marcarEnviado();
    }
    return;
  }

  try {
    await navigator.share({ files: [archivo], title: archivo.name });
    await marcarEnviado();
  } catch (error) {
    if (error.name === 'AbortError') return; // cerró el menú de compartir sin elegir nada
    if (error.name === 'NotAllowedError') {
      // Algunos celulares solo dejan compartir justo después de tocar un botón, y armar el PDF tardó.
      // Se ofrece un segundo botón que comparte al instante.
      estado.pdfParaCompartir = archivo;
      $('#dlg-compartir').showModal();
      return;
    }
    descargar(archivo); // cualquier otro problema: al menos que lo tenga descargado
  }
}

$('#btn-compartir-ahora').addEventListener('click', async () => {
  $('#dlg-compartir').close();
  try {
    await navigator.share({ files: [estado.pdfParaCompartir], title: estado.pdfParaCompartir.name });
    await marcarEnviado();
  } catch (error) {
    if (error.name !== 'AbortError') avisar(error.message, true);
  }
});
$('#btn-cerrar-compartir').addEventListener('click', () => $('#dlg-compartir').close());

async function marcarEnviado() {
  if (!esBorrador()) return; // ya estaba enviado: compartirlo de nuevo no cambia nada
  usar(await api(`/presupuestos/${presupuestoId}/estado`, { method: 'PUT', body: { estado: 'enviado' } }));
  avisar('Presupuesto marcado como enviado');
}

// ---------- Estados, versiones y borrar ----------

async function cambiarEstado(nuevo) {
  if (nuevo === 'rechazado' && !confirm('¿Marcar este presupuesto como rechazado?')) return;
  usar(await api(`/presupuestos/${presupuestoId}/estado`, { method: 'PUT', body: { estado: nuevo } }));
  avisar(`Presupuesto marcado como "${ESTADOS_PRESUPUESTO[nuevo].toLowerCase()}"`);
}

async function nuevaVersion() {
  const respuesta = await fetch(`/api/presupuestos/${presupuestoId}/version`, { method: 'POST' });
  const datos = await respuesta.json().catch(() => ({}));
  // Si ya había una versión nueva en borrador, se abre esa
  if (respuesta.status === 409 && datos.id) {
    avisar('Ya había una versión nueva en borrador: te llevo a esa');
    location.href = `presupuesto.html?id=${datos.id}`;
    return;
  }
  if (!respuesta.ok) throw new Error(datos.error || `Error ${respuesta.status}`);
  location.href = `presupuesto.html?id=${datos.id}`;
}

async function borrarBorrador() {
  if (!confirm('¿Borrar este borrador? No se puede deshacer.')) return;
  await api(`/presupuestos/${presupuestoId}`, { method: 'DELETE' });
  estado.cambios = false;
  location.href = `trabajo.html?id=${estado.p.trabajo_id}`;
}

// ---------- Inicio ----------
cargar();
cargarFrecuentes();
