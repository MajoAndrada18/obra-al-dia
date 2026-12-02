// Obra al día: detalle de un trabajo (turnos y horas, materiales y fotos)
// Usa las funciones de comun.js

const trabajoId = Number(new URLSearchParams(location.search).get('id'));

const estado = {
  trabajo: null,          // el trabajo con turnos, materiales y fotos, como lo devuelve la API
  frecuentes: [],         // materiales que ya usó, para sugerir
  materialEditando: null, // el material que se está corrigiendo, o null si es uno nuevo
  fotoAbierta: null,      // la foto que se está viendo en grande
};

// ---------- Carga ----------

async function cargarTrabajo() {
  if (!Number.isInteger(trabajoId) || trabajoId < 1) {
    $('#ficha').innerHTML = '<p class="vacio">Falta indicar qué trabajo mostrar.</p>';
    return;
  }
  try {
    estado.trabajo = await api(`/trabajos/${trabajoId}`);
  } catch (error) {
    $('#ficha').innerHTML = `<p class="vacio">${esc(error.message)}</p>`;
    return;
  }
  const t = estado.trabajo;
  document.title = `${t.titulo} · Obra al día`;
  $('#volver').href = `cliente.html?id=${t.cliente_id}`;
  $('#volver').textContent = `‹ ${t.cliente_nombre}`;
  for (const id of ['#resumen', '#seccion-presupuestos', '#seccion-cobros', '#seccion-turnos', '#seccion-materiales', '#seccion-fotos']) $(id).hidden = false;

  dibujarFicha();
  dibujarResumen();
  dibujarTurnos();
  dibujarMateriales();
  dibujarFotos();
  cargarPresupuestos();
  cargarCobros();
}

async function cargarFrecuentes() {
  try {
    estado.frecuentes = await api('/materiales/frecuentes');
    $('#frecuentes').innerHTML = estado.frecuentes
      .map((f) => `<option value="${esc(f.nombre)}"></option>`).join('');
  } catch {
    // Si falla, simplemente no hay sugerencias
  }
}

// ---------- Ficha y resumen ----------

function dibujarFicha() {
  const t = estado.trabajo;
  $('#ficha').innerHTML = `
    <div class="ficha-cabecera">
      <h2>${esc(t.titulo)}</h2>
    </div>
    <dl class="ficha-datos">
      <dt>Cliente</dt><dd><a href="cliente.html?id=${t.cliente_id}">${esc(t.cliente_nombre)}</a></dd>
      ${t.direccion_trabajo ? `<dt>Dirección</dt><dd><a href="${linkMapa(t.direccion_trabajo)}" target="_blank" rel="noopener">📍 ${esc(t.direccion_trabajo)}</a></dd>` : ''}
      ${t.descripcion ? `<dt>Descripción</dt><dd class="turno-notas">${esc(t.descripcion)}</dd>` : ''}
      <dt><label for="estado-trabajo">Estado</label></dt>
      <dd>
        <select id="estado-trabajo" class="select-chico">
          ${Object.entries(ESTADOS_TRABAJO).map(([valor, texto]) => `<option value="${valor}" ${valor === t.estado ? 'selected' : ''}>${texto}</option>`).join('')}
        </select>
      </dd>
    </dl>`;

  // Cambiar el estado sin abrir ningún formulario
  $('#estado-trabajo').addEventListener('change', async (evento) => {
    const select = evento.target;
    select.disabled = true;
    try {
      await api(`/trabajos/${trabajoId}`, {
        method: 'PUT',
        body: { cliente_id: t.cliente_id, titulo: t.titulo, descripcion: t.descripcion, direccion: t.direccion, estado: select.value },
      });
      t.estado = select.value;
      avisar(`Trabajo marcado como "${ESTADOS_TRABAJO[t.estado].toLowerCase()}"`);
    } catch (error) {
      select.value = t.estado;
      avisar(error.message, true);
    } finally {
      select.disabled = false;
    }
  });
}

function dibujarResumen() {
  const t = estado.trabajo;
  const realizados = t.turnos.filter((tu) => tu.estado === 'realizado').length;
  $('#resumen').innerHTML = `
    <div class="dato">
      <span class="dato-valor">${formatoHoras(t.horas_totales)}</span>
      <span class="dato-nombre">trabajadas${realizados ? ` en ${realizados} turno${realizados > 1 ? 's' : ''}` : ''}</span>
    </div>
    <div class="dato">
      <span class="dato-valor">${formatoPlata(t.total_materiales)}</span>
      <span class="dato-nombre">en materiales${t.materiales_sin_precio ? ` <span class="falta">(${t.materiales_sin_precio} sin precio)</span>` : ''}</span>
    </div>
    <div class="dato">
      <span class="dato-valor">${t.fotos.length}</span>
      <span class="dato-nombre">foto${t.fotos.length === 1 ? '' : 's'}</span>
    </div>`;
}

// ---------- Presupuestos ----------

async function cargarPresupuestos() {
  try {
    const presupuestos = await api(`/presupuestos?trabajo_id=${trabajoId}`);
    $('#lista-presupuestos').innerHTML = presupuestos.length
      ? presupuestos.map((p) => `
        <a class="fila-cliente fila-presupuesto estado-${p.estado_actual}" href="presupuesto.html?id=${p.id}">
          <span class="fila-nombre">${numeroPresupuesto(p)}
            <span class="etiqueta ${p.estado_actual}">${ESTADOS_PRESUPUESTO[p.estado_actual]}</span>
          </span>
          <span class="fila-dato">${fechaCorta(p.fecha)} · ${p.cantidad_items} renglón${p.cantidad_items === 1 ? '' : 'es'}</span>
          <span class="fila-total">${formatoPlata(p.totales.total)}</span>
        </a>`).join('')
      : '<p class="vacio">Todavía no hay presupuestos. Al crear uno se copian los materiales del trabajo.</p>';
  } catch (error) {
    $('#lista-presupuestos').innerHTML = `<p class="error">${esc(error.message)}</p>`;
  }
}

$('#btn-nuevo-presupuesto').addEventListener('click', async (evento) => {
  const boton = evento.currentTarget;
  boton.disabled = true;
  try {
    const p = await api('/presupuestos', { method: 'POST', body: { trabajo_id: trabajoId } });
    location.href = `presupuesto.html?id=${p.id}`;
  } catch (error) {
    avisar(error.message, true);
    boton.disabled = false;
  }
});

// ---------- Cobros ----------

let cuenta = null; // la cuenta del trabajo: total, pagado, saldo, adicionales y pagos
let pagoRecienCargado = null; // para resaltar su botón de recibo

async function cargarCobros() {
  try {
    cuenta = await api(`/cobros/trabajo/${trabajoId}`);
  } catch (error) {
    $('#cuenta').innerHTML = `<p class="error">${esc(error.message)}</p>`;
    return;
  }
  dibujarCuenta();
  dibujarAdicionales();
  dibujarPagos();
}

const numeroRecibo = (pago) => String(pago.numero_recibo).padStart(4, '0');

function dibujarCuenta() {
  const c = cuenta;
  // De dónde sale lo que se cobra: los presupuestos aceptados o, si no hay, un monto a mano
  const origen = c.presupuestos.length
    ? c.presupuestos.map((p) => `
        <div class="total-fila">
          <span><a href="presupuesto.html?id=${p.id}">Presupuesto ${numeroPresupuesto(p)}</a> aceptado</span>
          <span>${formatoPlata(p.total)}</span>
        </div>`).join('')
    : `
      <form id="form-monto" class="monto-manual">
        <label>Sin presupuesto aceptado. Monto a cobrar:
          <span class="monto-manual-fila">
            <input id="monto-manual" inputmode="decimal" value="${c.monto_manual === null ? '' : formatoNumero(c.monto_manual)}" placeholder="Ej: 25.000">
            <button class="btn">Guardar</button>
          </span>
        </label>
      </form>`;

  let saldo = '';
  if (c.saldo > 0) {
    saldo = `<div class="total-fila total-final"><span>Saldo pendiente</span><span>${formatoPlata(c.saldo)}</span></div>`;
  } else if (c.saldo < 0) {
    saldo = `<div class="total-fila total-final saldo-favor"><span>Saldo a favor del cliente</span><span>${formatoPlata(-c.saldo)}</span></div>`;
  } else if (c.total > 0) {
    saldo = '<div class="total-fila total-final saldo-cero"><span>Pagado en su totalidad ✓</span><span></span></div>';
  }

  $('#cuenta').innerHTML = `
    ${origen}
    ${c.adicionales ? `<div class="total-fila"><span>Adicionales</span><span>${formatoPlata(c.adicionales)}</span></div>` : ''}
    <div class="total-fila total-separado"><strong>Total a cobrar</strong><strong>${formatoPlata(c.total)}</strong></div>
    <div class="total-fila"><span>Pagado</span><span>${formatoPlata(c.pagado)}</span></div>
    ${saldo}`;

  $('#form-monto')?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const monto = leerNumero($('#monto-manual').value);
    if (Number.isNaN(monto)) return avisar('El monto tiene que ser un número (ej: 25.000)', true);
    try {
      await api(`/cobros/trabajo/${trabajoId}/monto`, { method: 'PUT', body: { monto_manual: monto } });
      avisar('Monto a cobrar guardado');
      await cargarCobros();
    } catch (error) {
      avisar(error.message, true);
    }
  });
}

function dibujarAdicionales() {
  const lista = cuenta.lista_adicionales;
  $('#lista-adicionales').innerHTML = lista.length
    ? `<ul class="materiales caja">${lista.map((a) => `
        <li class="material">
          <div class="material-texto"><strong>${esc(a.descripcion)}</strong><span class="suave">${fechaCorta(a.fecha)}</span></div>
          <div class="material-total">${formatoPlata(a.monto)}</div>
          <div class="material-botones">
            <button class="btn btn-chico btn-peligro" data-borrar-adicional="${a.id}" aria-label="Borrar adicional">✕</button>
          </div>
        </li>`).join('')}</ul>`
    : '<p class="suave">Sin adicionales.</p>';
}

function dibujarPagos() {
  const pagos = cuenta.pagos;
  $('#lista-pagos').innerHTML = pagos.length
    ? `<ul class="materiales caja">${pagos.map((pg) => `
        <li class="material ${pg.id === pagoRecienCargado ? 'resaltado' : ''}">
          <div class="material-texto">
            <strong>${formatoPlata(pg.monto)} · ${MEDIOS_PAGO[pg.medio]}</strong>
            <span class="suave">${fechaCorta(pg.fecha)} · Recibo N° ${numeroRecibo(pg)}</span>
            ${pg.nota ? `<span class="suave">${esc(pg.nota)}</span>` : ''}
          </div>
          <div class="material-botones">
            <button class="btn btn-chico ${pg.id === pagoRecienCargado ? 'btn-principal' : ''}" data-recibo="${pg.id}">${puedeCompartirArchivos ? '📤' : '⬇'} Recibo</button>
            <button class="btn btn-chico btn-peligro" data-borrar-pago="${pg.id}" aria-label="Borrar pago">✕</button>
          </div>
        </li>`).join('')}</ul>`
    : '<p class="suave">Todavía no hay pagos.</p>';
}

// ---------- Formularios de adicional y de pago ----------

function abrirForm(id) {
  const form = $(`#${id}`);
  form.reset();
  form.querySelector('.error').hidden = true;
  form.hidden = false;
  form.querySelector('input').focus();
}

function errorDeForm(id, mensaje) {
  const error = $(`#${id} .error`);
  error.textContent = mensaje;
  error.hidden = false;
}

document.querySelectorAll('[data-cerrar-form]').forEach((boton) => {
  boton.addEventListener('click', () => { $(`#${boton.dataset.cerrarForm}`).hidden = true; });
});

$('#btn-adicional').addEventListener('click', () => {
  abrirForm('form-adicional');
  $('#a-fecha').value = hoy();
});

$('#btn-pago').addEventListener('click', () => {
  abrirForm('form-pago');
  $('#pg-fecha').value = hoy();
  // Viene con el saldo pendiente, que es lo más común; se cambia si paga una parte
  if (cuenta?.saldo > 0) $('#pg-monto').value = formatoNumero(cuenta.saldo);
  $('#pg-monto').select();
});

$('#form-adicional').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const monto = leerNumero($('#a-monto').value);
  if (monto === null || Number.isNaN(monto)) return errorDeForm('form-adicional', 'El monto tiene que ser un número (ej: 30.000)');
  try {
    await api('/cobros/adicionales', {
      method: 'POST',
      body: { trabajo_id: trabajoId, descripcion: $('#a-descripcion').value, monto, fecha: $('#a-fecha').value },
    });
    $('#form-adicional').hidden = true;
    avisar('Adicional agregado');
    await cargarCobros();
  } catch (error) {
    errorDeForm('form-adicional', error.message);
  }
});

$('#form-pago').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const monto = leerNumero($('#pg-monto').value);
  if (monto === null || Number.isNaN(monto)) return errorDeForm('form-pago', 'El monto tiene que ser un número (ej: 150.000)');
  const saldo = Math.max(cuenta?.saldo || 0, 0);
  if (cuenta && monto > saldo + 0.001
      && !confirm(`El pago (${formatoPlata(monto)}) es mayor que el saldo pendiente (${formatoPlata(saldo)}). ¿Registrarlo igual?`)) {
    return;
  }
  try {
    const pago = await api('/cobros/pagos', {
      method: 'POST',
      body: { trabajo_id: trabajoId, fecha: $('#pg-fecha').value, monto, medio: $('#pg-medio').value, nota: $('#pg-nota').value },
    });
    $('#form-pago').hidden = true;
    pagoRecienCargado = pago.id;
    avisar(`Pago registrado (recibo N° ${numeroRecibo(pago)}). Tocá "Recibo" para mandárselo.`);
    await cargarCobros();
  } catch (error) {
    errorDeForm('form-pago', error.message);
  }
});

// Botones de las listas: recibo, borrar pago y borrar adicional
$('#seccion-cobros').addEventListener('click', async (evento) => {
  const boton = evento.target.closest('button[data-recibo], button[data-borrar-pago], button[data-borrar-adicional]');
  if (!boton) return;
  boton.disabled = true;
  try {
    if (boton.dataset.recibo) {
      const resultado = await compartirPDF(`/api/cobros/pagos/${boton.dataset.recibo}/recibo`);
      if (resultado === 'descargado') avisar('Recibo descargado');
    } else if (boton.dataset.borrarPago) {
      const pago = cuenta.pagos.find((pg) => pg.id === Number(boton.dataset.borrarPago));
      if (!confirm(`¿Borrar el pago de ${formatoPlata(pago.monto)} del ${fechaCorta(pago.fecha)}? El recibo N° ${numeroRecibo(pago)} queda anulado.`)) return;
      await api(`/cobros/pagos/${pago.id}`, { method: 'DELETE' });
      avisar('Pago borrado');
      await cargarCobros();
    } else {
      if (!confirm('¿Borrar este adicional?')) return;
      await api(`/cobros/adicionales/${boton.dataset.borrarAdicional}`, { method: 'DELETE' });
      avisar('Adicional borrado');
      await cargarCobros();
    }
  } catch (error) {
    avisar(error.message, true);
  } finally {
    boton.disabled = false;
  }
});

// ---------- Turnos ----------

function dibujarTurnos() {
  const turnos = estado.trabajo.turnos;
  $('#lista-turnos').innerHTML = turnos.length
    ? `<ul class="lista-turnos-trabajo">${turnos.map((tu) => `
        <li class="estado-${tu.estado}">
          <a href="agenda.html?fecha=${tu.fecha}">${diaYFecha(tu.fecha)}/${tu.fecha.slice(2, 4)}</a>
          · ${hhmm(tu.hora_inicio)} a ${hhmm(tu.hora_fin)}
          ${tu.estado === 'realizado'
            ? ` · <strong>${tu.horas_reales !== null ? `${formatoHoras(tu.horas_reales)} trabajadas` : 'sin horas cargadas'}</strong>`
            : ''}
          ${tu.estado === 'programado' ? '' : `<span class="etiqueta ${tu.estado}">${tu.estado}</span>`}
        </li>`).join('')}</ul>`
    : '<p class="suave">Sin turnos. Se agendan desde la <a href="agenda.html">Agenda</a>.</p>';
}

// ---------- Materiales ----------

function dibujarMateriales() {
  const t = estado.trabajo;
  if (!t.materiales.length) {
    $('#lista-materiales').innerHTML = '<p class="vacio">Todavía no hay materiales cargados.</p>';
    return;
  }
  $('#lista-materiales').innerHTML = `
    <ul class="materiales caja">
      ${t.materiales.map((m) => `
        <li class="material">
          <div class="material-texto">
            <strong>${esc(m.nombre)}</strong>
            <span class="suave">
              ${formatoNumero(m.cantidad)}${m.unidad ? ` ${esc(m.unidad)}` : ''}
              ${m.precio_unitario !== null ? ` × ${formatoPlata(m.precio_unitario)}` : ''}
            </span>
          </div>
          <div class="material-total">
            ${m.precio_unitario !== null
              ? formatoPlata(Math.round(m.cantidad * m.precio_unitario * 100) / 100)
              : '<span class="falta">sin precio</span>'}
          </div>
          <div class="material-botones">
            <button class="btn btn-chico" data-accion="editar" data-id="${m.id}">Editar</button>
            <button class="btn btn-chico btn-peligro" data-accion="borrar" data-id="${m.id}" aria-label="Borrar ${esc(m.nombre)}">✕</button>
          </div>
        </li>`).join('')}
      <li class="material material-suma">
        <strong>Total materiales</strong>
        <strong>${formatoPlata(t.total_materiales)}</strong>
      </li>
    </ul>`;
}

function abrirFormMaterial(material = null) {
  estado.materialEditando = material;
  $('#m-titulo-form').textContent = material ? 'Corregir material' : 'Nuevo material';
  $('#btn-guardar-material').textContent = material ? 'Guardar cambios' : 'Agregar';
  $('#m-nombre').value = material?.nombre || '';
  // Se muestran como se escriben acá: "2,5" y "1.500,50"
  $('#m-cantidad').value = material ? formatoNumero(material.cantidad) : '';
  $('#m-unidad').value = material?.unidad || '';
  $('#m-precio').value = material?.precio_unitario != null ? formatoNumero(material.precio_unitario) : '';
  $('#m-error').hidden = true;
  $('#form-material').hidden = false;
  $('#btn-agregar-material').hidden = true;
  $('#form-material').scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('#m-nombre').focus();
}

function cerrarFormMaterial() {
  $('#form-material').hidden = true;
  $('#btn-agregar-material').hidden = false;
  estado.materialEditando = null;
}

$('#btn-agregar-material').addEventListener('click', () => abrirFormMaterial());
$('#btn-cancelar-material').addEventListener('click', cerrarFormMaterial);

// Al elegir un material frecuente, completa la unidad y el último precio (si están vacíos)
$('#m-nombre').addEventListener('change', () => {
  const nombre = $('#m-nombre').value.trim().toLowerCase();
  const frecuente = estado.frecuentes.find((f) => f.nombre.toLowerCase() === nombre);
  if (!frecuente) return;
  if (!$('#m-unidad').value && frecuente.unidad) $('#m-unidad').value = frecuente.unidad;
  if (!$('#m-precio').value && frecuente.precio_unitario !== null) {
    $('#m-precio').value = formatoNumero(frecuente.precio_unitario);
  }
});

$('#form-material').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const boton = $('#btn-guardar-material');
  boton.disabled = true;
  const m = estado.materialEditando;
  try {
    const cantidad = leerNumero($('#m-cantidad').value);
    const precio = leerNumero($('#m-precio').value);
    if (Number.isNaN(cantidad)) throw new Error('La cantidad tiene que ser un número (ej: 20 o 2,5)');
    if (Number.isNaN(precio)) throw new Error('El precio tiene que ser un número (ej: 850, 1.500 o 1.250,50)');

    await api(m ? `/materiales/${m.id}` : '/materiales', {
      method: m ? 'PUT' : 'POST',
      body: {
        trabajo_id: trabajoId,
        nombre: $('#m-nombre').value,
        cantidad,
        unidad: $('#m-unidad').value,
        precio_unitario: precio,
      },
    });
    avisar(m ? 'Material corregido' : 'Material agregado');
    cerrarFormMaterial();
    await Promise.all([cargarTrabajo(), cargarFrecuentes()]);
  } catch (error) {
    $('#m-error').textContent = error.message;
    $('#m-error').hidden = false;
  } finally {
    boton.disabled = false;
  }
});

$('#lista-materiales').addEventListener('click', async (evento) => {
  const boton = evento.target.closest('button[data-accion]');
  if (!boton) return;
  const material = estado.trabajo.materiales.find((m) => m.id === Number(boton.dataset.id));

  if (boton.dataset.accion === 'editar') return abrirFormMaterial(material);

  if (!confirm(`¿Borrar "${material.nombre}"?`)) return;
  boton.disabled = true;
  try {
    await api(`/materiales/${material.id}`, { method: 'DELETE' });
    avisar('Material borrado');
    await cargarTrabajo();
  } catch (error) {
    avisar(error.message, true);
    boton.disabled = false;
  }
});

// ---------- Fotos ----------

function dibujarFotos() {
  const fotos = estado.trabajo.fotos;
  $('#lista-fotos').innerHTML = fotos.length
    ? fotos.map((f) => `
      <button class="foto" data-id="${f.id}">
        <img src="/api/fotos/${f.id}/imagen" alt="${esc(f.descripcion || 'Foto del trabajo')}" loading="lazy">
        ${f.descripcion ? `<span class="foto-texto">${esc(f.descripcion)}</span>` : ''}
      </button>`).join('')
    : '<p class="vacio">Todavía no hay fotos. Tocá <strong>+ Foto</strong> para sacar una o elegirla de la galería.</p>';
}

async function subirFoto(blob) {
  const respuesta = await fetch(`/api/fotos?trabajo_id=${trabajoId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'image/jpeg' },
    body: blob,
  });
  if (respuesta.status === 401) {
    location.replace('/login.html');
    throw new Error('Tenés que ingresar de nuevo');
  }
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(datos.error || `Error ${respuesta.status}`);
  return datos;
}

$('#input-fotos').addEventListener('change', async (evento) => {
  const archivos = [...evento.target.files];
  evento.target.value = ''; // para poder volver a elegir la misma foto
  if (!archivos.length) return;

  const estadoSubida = $('#estado-subida');
  estadoSubida.hidden = false;
  let subidas = 0;
  const errores = [];
  for (const [i, archivo] of archivos.entries()) {
    estadoSubida.textContent = `Subiendo foto ${i + 1} de ${archivos.length}…`;
    try {
      // Lado mayor de 1600 px, JPEG al 80 %: una foto de 4 MB queda en unos 300 KB
      await subirFoto(await achicarImagen(archivo));
      subidas += 1;
    } catch (error) {
      errores.push(error.message);
    }
  }
  estadoSubida.hidden = true;

  if (subidas) {
    avisar(subidas === 1 ? 'Foto subida. Tocala para agregarle una descripción' : `${subidas} fotos subidas`);
    await cargarTrabajo();
  }
  if (errores.length) avisar(errores.join(' · '), true);
});

// Ver una foto en grande, cambiarle la descripción o borrarla
const dialogoFoto = $('#dlg-foto');

$('#lista-fotos').addEventListener('click', (evento) => {
  const boton = evento.target.closest('.foto');
  if (!boton) return;
  const foto = estado.trabajo.fotos.find((f) => f.id === Number(boton.dataset.id));
  estado.fotoAbierta = foto;
  $('#foto-grande').src = `/api/fotos/${foto.id}/imagen`;
  $('#foto-grande').alt = foto.descripcion || 'Foto del trabajo';
  $('#foto-descripcion').value = foto.descripcion || '';
  $('#foto-error').hidden = true;
  dialogoFoto.showModal();
});

document.querySelectorAll('[data-cerrar]').forEach((boton) => {
  boton.addEventListener('click', () => boton.closest('dialog').close());
});

$('#form-foto').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  try {
    await api(`/fotos/${estado.fotoAbierta.id}`, { method: 'PUT', body: { descripcion: $('#foto-descripcion').value } });
    dialogoFoto.close();
    avisar('Descripción guardada');
    await cargarTrabajo();
  } catch (error) {
    $('#foto-error').textContent = error.message;
    $('#foto-error').hidden = false;
  }
});

$('#btn-borrar-foto').addEventListener('click', async () => {
  if (!confirm('¿Borrar esta foto? No se puede deshacer.')) return;
  try {
    await api(`/fotos/${estado.fotoAbierta.id}`, { method: 'DELETE' });
    dialogoFoto.close();
    avisar('Foto borrada');
    await cargarTrabajo();
  } catch (error) {
    $('#foto-error').textContent = error.message;
    $('#foto-error').hidden = false;
  }
});

// ---------- Inicio ----------
cargarTrabajo();
cargarFrecuentes();
