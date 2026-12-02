// Obra al día: ficha de un cliente con su historial de trabajos
// Usa las funciones de comun.js

const clienteId = Number(new URLSearchParams(location.search).get('id'));

const estado = {
  cliente: null,          // el cliente con sus trabajos, como lo devuelve la API
  trabajoEditando: null,  // el trabajo que se está editando, o null si es uno nuevo
};

// ---------- Ficha ----------

async function cargarCliente() {
  if (!Number.isInteger(clienteId) || clienteId < 1) {
    $('#ficha').innerHTML = '<p class="vacio">Falta indicar qué cliente mostrar.</p>';
    return;
  }
  try {
    estado.cliente = await api(`/clientes/${clienteId}`);
  } catch (error) {
    $('#ficha').innerHTML = `<p class="vacio">${esc(error.message)}</p>`;
    $('#btn-nuevo-trabajo').hidden = true;
    return;
  }
  document.title = `${estado.cliente.nombre} · Obra al día`;
  dibujarFicha();
  dibujarTrabajos();
}

function dibujarFicha() {
  const c = estado.cliente;
  const whatsapp = linkWhatsApp(c.telefono);
  $('#ficha').innerHTML = `
    <div class="ficha-cabecera">
      <h2>${esc(c.nombre)}</h2>
      <button class="btn" id="btn-editar-cliente">Editar</button>
    </div>
    <dl class="ficha-datos">
      <dt>Teléfono</dt><dd>${c.telefono ? esc(c.telefono) : '<span class="suave">Sin cargar</span>'}</dd>
      <dt>Dirección</dt><dd>${c.direccion
        ? `<a href="${linkMapa(c.direccion)}" target="_blank" rel="noopener">${icono('pin')} ${esc(c.direccion)}</a>`
        : '<span class="suave">Sin cargar</span>'}</dd>
      ${c.notas ? `<dt>Notas</dt><dd class="turno-notas">${esc(c.notas)}</dd>` : ''}
      <dt>Cliente desde</dt><dd>${fechaCorta(c.creado_en.slice(0, 10))}</dd>
    </dl>
    ${c.telefono ? `
      <div class="acciones acciones-ficha">
        ${whatsapp ? `<a class="btn btn-whatsapp" href="${whatsapp}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
        <a class="btn" href="tel:${esc(c.telefono)}">Llamar</a>
      </div>` : ''}`;
  $('#btn-editar-cliente').addEventListener('click', abrirFormCliente);
}

// ---------- Trabajos ----------

function resumenTrabajo(t) {
  const partes = [t.cantidad_turnos === 1 ? '1 turno' : `${t.cantidad_turnos} turnos`];
  if (t.ultimo_turno) partes.push(`último ${fechaCorta(t.ultimo_turno)}`);
  if (t.proximo_turno) partes.push(`próximo ${fechaCorta(t.proximo_turno)}`);
  return partes.join(' · ');
}

function dibujarTrabajos() {
  const trabajos = estado.cliente.trabajos;
  $('#lista-trabajos').innerHTML = trabajos.length
    ? trabajos.map((t) => `
      <details class="trabajo estado-${t.estado}" data-id="${t.id}">
        <summary>
          <span class="trabajo-titulo">${esc(t.titulo)} <span class="etiqueta ${t.estado}">${ESTADOS_TRABAJO[t.estado]}</span></span>
          <span class="turno-horario">${resumenTrabajo(t)}</span>
        </summary>
        <div class="trabajo-cuerpo">
          <dl class="turno-detalle">
            ${t.descripcion ? `<dt>Descripción</dt><dd class="turno-notas">${esc(t.descripcion)}</dd>` : ''}
            ${t.direccion ? `<dt>Dirección</dt><dd><a href="${linkMapa(t.direccion)}" target="_blank" rel="noopener">${icono('pin')} ${esc(t.direccion)}</a></dd>` : ''}
            <dt>Creado</dt><dd>${fechaCorta(t.creado_en.slice(0, 10))}</dd>
          </dl>
          <h3 class="subtitulo">Turnos</h3>
          <div class="turnos-trabajo"><p class="suave">Cargando…</p></div>
          <div class="acciones">
            <a class="btn btn-principal" href="trabajo.html?id=${t.id}">Materiales, horas y fotos ›</a>
            <button class="btn" data-accion="editar-trabajo" data-id="${t.id}">Editar trabajo</button>
          </div>
        </div>
      </details>`).join('')
    : '<p class="vacio">Este cliente todavía no tiene trabajos.<br>Tocá <strong>+ Trabajo</strong> para cargar uno.</p>';
}

// Los turnos de cada trabajo se piden recién al abrirlo
$('#lista-trabajos').addEventListener('toggle', async (evento) => {
  const tarjeta = evento.target;
  if (!tarjeta.open || tarjeta.dataset.cargado) return;
  tarjeta.dataset.cargado = 'si';
  const contenedor = tarjeta.querySelector('.turnos-trabajo');
  try {
    const trabajo = await api(`/trabajos/${tarjeta.dataset.id}`);
    contenedor.innerHTML = trabajo.turnos.length
      ? `<ul class="lista-turnos-trabajo">${trabajo.turnos.map((tu) => `
          <li class="estado-${tu.estado}">
            <a href="agenda.html?fecha=${tu.fecha}">${diaYFecha(tu.fecha)}/${tu.fecha.slice(2, 4)}</a>
            · ${hhmm(tu.hora_inicio)} a ${hhmm(tu.hora_fin)}
            ${tu.estado === 'programado' ? '' : `<span class="etiqueta ${tu.estado}">${tu.estado}</span>`}
          </li>`).join('')}</ul>`
      : '<p class="suave">Sin turnos agendados. Se agendan desde la Agenda.</p>';
  } catch (error) {
    contenedor.innerHTML = `<p class="error">${esc(error.message)}</p>`;
    delete tarjeta.dataset.cargado;
  }
}, true); // "toggle" no burbujea: se escucha en la fase de captura

$('#lista-trabajos').addEventListener('click', (evento) => {
  const boton = evento.target.closest('[data-accion="editar-trabajo"]');
  if (!boton) return;
  const trabajo = estado.cliente.trabajos.find((t) => t.id === Number(boton.dataset.id));
  abrirFormTrabajo(trabajo);
});

// ---------- Formularios ----------

document.querySelectorAll('[data-cerrar]').forEach((boton) => {
  boton.addEventListener('click', () => boton.closest('dialog').close());
});

function mostrarError(selector, texto) {
  $(selector).textContent = texto;
  $(selector).hidden = !texto;
}

function abrirFormCliente() {
  const c = estado.cliente;
  $('#c-nombre').value = c.nombre;
  $('#c-telefono').value = c.telefono || '';
  $('#c-direccion').value = c.direccion || '';
  $('#c-notas').value = c.notas || '';
  mostrarError('#c-error', '');
  $('#dlg-cliente').showModal();
}

$('#form-cliente').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const boton = evento.submitter;
  boton.disabled = true;
  try {
    await api(`/clientes/${clienteId}`, {
      method: 'PUT',
      body: {
        nombre: $('#c-nombre').value,
        telefono: $('#c-telefono').value,
        direccion: $('#c-direccion').value,
        notas: $('#c-notas').value,
      },
    });
    $('#dlg-cliente').close();
    avisar('Cliente actualizado');
    await cargarCliente();
  } catch (error) {
    mostrarError('#c-error', error.message);
  } finally {
    boton.disabled = false;
  }
});

function abrirFormTrabajo(trabajo = null) {
  estado.trabajoEditando = trabajo;
  $('#t-titulo-form').textContent = trabajo ? 'Editar trabajo' : 'Nuevo trabajo';
  $('#t-titulo').value = trabajo?.titulo || '';
  $('#t-descripcion').value = trabajo?.descripcion || '';
  $('#t-direccion').value = trabajo?.direccion || '';
  $('#t-estado').value = trabajo?.estado || 'pendiente';
  mostrarError('#t-error', '');
  $('#dlg-trabajo').showModal();
}

$('#btn-nuevo-trabajo').addEventListener('click', () => abrirFormTrabajo());

$('#form-trabajo').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const boton = evento.submitter;
  boton.disabled = true;
  const t = estado.trabajoEditando;
  try {
    await api(t ? `/trabajos/${t.id}` : '/trabajos', {
      method: t ? 'PUT' : 'POST',
      body: {
        cliente_id: clienteId,
        titulo: $('#t-titulo').value,
        descripcion: $('#t-descripcion').value,
        direccion: $('#t-direccion').value,
        estado: $('#t-estado').value,
      },
    });
    $('#dlg-trabajo').close();
    avisar(t ? 'Trabajo actualizado' : 'Trabajo creado');
    await cargarCliente();
  } catch (error) {
    mostrarError('#t-error', error.message);
  } finally {
    boton.disabled = false;
  }
});

// ---------- Inicio ----------
cargarCliente();
