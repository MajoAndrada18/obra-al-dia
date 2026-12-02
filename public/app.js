// Obra al día: agenda de turnos con calendario del mes

const ZONA = 'America/Argentina/Tucuman';

const estado = {
  mes: null,           // primer día del mes que se ve, ej: '2026-12-01'
  seleccionado: null,  // el día elegido, ej: '2026-12-02'
  turnos: [],          // los turnos de todas las fechas visibles en el calendario
  editando: null,      // el turno que se está editando, o null si es uno nuevo
};

const $ = (selector) => document.querySelector(selector);

// ---------- Fechas ----------
// Las fechas se manejan como texto 'AAAA-MM-DD', igual que en la API.
// Para calcular, se usa el mediodía UTC y así la zona horaria no corre el día.

function hoy() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: ZONA });
}

function aFecha(texto) {
  return new Date(`${texto}T12:00:00Z`);
}

function sumarDias(texto, dias) {
  const d = aFecha(texto);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const diaSemana = (texto) => aFecha(texto).getUTCDay(); // domingo = 0
const primeroDelMes = (texto) => `${texto.slice(0, 7)}-01`;

function sumarMeses(primero, meses) {
  const d = aFecha(primero);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + meses);
  return d.toISOString().slice(0, 10);
}

function ultimoDelMes(primero) {
  return sumarDias(sumarMeses(primero, 1), -1);
}

function formatoFecha(texto, opciones) {
  return aFecha(texto).toLocaleDateString('es-AR', { timeZone: 'UTC', ...opciones });
}

// "miércoles 2/12" (largo) o "mié 2/12" (corto), igual en cualquier navegador
function diaYFecha(texto, largo = false) {
  const d = aFecha(texto);
  const dia = formatoFecha(texto, { weekday: largo ? 'long' : 'short' }).replace('.', '');
  return `${dia} ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
}

function formatoDuracion(minutos) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

const hhmm = (hora) => hora.slice(0, 5);

// ---------- Utilidades ----------

// Evita que un texto cargado por el usuario se interprete como HTML
function esc(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

async function api(ruta, { method = 'GET', body } = {}) {
  const respuesta = await fetch(`/api${ruta}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  // Sesión vencida o cerrada en otro lado: volver al login
  if (respuesta.status === 401) {
    location.replace('/login.html');
    throw new Error('Tenés que ingresar de nuevo');
  }
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(datos.error || `Error ${respuesta.status}`);
  return datos;
}

$('#btn-salir').addEventListener('click', async () => {
  await fetch('/api/auth/salir', { method: 'POST' }).catch(() => {});
  location.replace('/login.html');
});

let temporizadorAviso;
function avisar(texto, esError = false) {
  const aviso = $('#aviso');
  aviso.textContent = texto;
  aviso.classList.toggle('error-aviso', esError);
  aviso.hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { aviso.hidden = true; }, esError ? 6000 : 3000);
}

// ---------- WhatsApp, teléfono y mapa ----------

// Arma el link de WhatsApp para un número argentino.
// wa.me pide el número completo: 54 + 9 + característica + número, sin el 0 ni el 15.
// Ej: 381 555-0101 → 5493815550101. Si el número se cargó con el 15 (381 15 555-0101),
// conviene corregirlo en el cliente: no hay forma segura de quitarlo automáticamente.
function numeroWhatsApp(telefono) {
  let n = String(telefono || '').replace(/\D/g, '');
  if (!n) return null;
  if (n.startsWith('54')) n = n.slice(2);
  if (n.startsWith('9')) n = n.slice(1);
  if (n.startsWith('0')) n = n.slice(1);
  return `549${n}`;
}

function mensajeConfirmacion(t) {
  const lugar = t.direccion ? `, en ${t.direccion}` : '';
  return `Hola ${t.cliente_nombre}! Te confirmo el turno para "${t.titulo}" el ${diaYFecha(t.fecha, true)} `
    + `a las ${hhmm(t.hora_inicio)} hs${lugar}. Cualquier cosa avisame. ¡Gracias!`;
}

function linkWhatsApp(t) {
  const numero = numeroWhatsApp(t.cliente_telefono);
  return numero ? `https://wa.me/${numero}?text=${encodeURIComponent(mensajeConfirmacion(t))}` : null;
}

function linkMapa(direccion) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`;
}

// ---------- Carga de datos ----------

// La grilla arranca el domingo anterior al día 1 y termina el sábado posterior al último día
function rangoGrilla(primero) {
  const desde = sumarDias(primero, -diaSemana(primero));
  const ultimo = ultimoDelMes(primero);
  const hasta = sumarDias(ultimo, 6 - diaSemana(ultimo));
  return { desde, hasta };
}

const turnosDe = (fecha) => estado.turnos.filter((t) => t.fecha === fecha);

async function cargarMes() {
  const { desde, hasta } = rangoGrilla(estado.mes);
  try {
    estado.turnos = await api(`/turnos?desde=${desde}&hasta=${hasta}`);
  } catch (error) {
    estado.turnos = [];
    avisar(`No se pudo cargar la agenda: ${error.message}`, true);
  }
  dibujar();
}

// Elige un día. Si es de otro mes, el calendario pasa a ese mes y vuelve a pedir los turnos.
function elegirDia(fecha) {
  estado.seleccionado = fecha;
  if (primeroDelMes(fecha) !== estado.mes) {
    estado.mes = primeroDelMes(fecha);
    cargarMes();
  } else {
    dibujar();
  }
}

// ---------- Calendario ----------

function dibujar() {
  dibujarCalendario();
  dibujarLista();
}

function dibujarCalendario() {
  const titulo = formatoFecha(estado.mes, { month: 'long', year: 'numeric' }).replace(' de ', ' ');
  $('#titulo-mes').textContent = titulo;

  const { desde, hasta } = rangoGrilla(estado.mes);
  const diaDeHoy = hoy();
  let html = '';

  for (let domingo = desde; domingo <= hasta; domingo = sumarDias(domingo, 7)) {
    // Una fila por semana
    html += '<div class="cal-semana">';
    let semanaTieneSeleccion = false;
    for (let i = 0; i < 7; i++) {
      const fecha = sumarDias(domingo, i);
      const activos = turnosDe(fecha).filter((t) => t.estado !== 'cancelado');
      const clases = ['cal-dia'];
      if (primeroDelMes(fecha) !== estado.mes) clases.push('otro-mes');
      if (fecha === diaDeHoy) clases.push('hoy');
      if (fecha === estado.seleccionado) { clases.push('elegido'); semanaTieneSeleccion = true; }

      const puntos = activos.slice(0, 6).map((t) => `<i class="punto ${t.estado}"></i>`).join('')
        + (activos.length > 6 ? '<i class="mas">+</i>' : '');
      const etiqueta = `${diaYFecha(fecha, true)}: ${activos.length ? `${activos.length} turno${activos.length > 1 ? 's' : ''}` : 'sin turnos'}`;

      html += `
        <button class="${clases.join(' ')}" data-fecha="${fecha}" aria-label="${etiqueta}" aria-pressed="${fecha === estado.seleccionado}">
          <span class="cal-numero">${aFecha(fecha).getUTCDate()}</span>
          <span class="cal-puntos">${puntos}</span>
        </button>`;
    }
    html += '</div>';

    // Debajo de la semana del día elegido, un resumen de sus turnos
    if (semanaTieneSeleccion) html += htmlResumen(turnosDe(estado.seleccionado));
  }
  $('#cal-grilla').innerHTML = html;
}

function htmlResumen(turnos) {
  if (!turnos.length) {
    return '<div class="cal-resumen"><p class="resumen-vacio">No hay turnos para este día. <button class="link" data-accion="nuevo">+ Agendar uno</button></p></div>';
  }
  return `
    <div class="cal-resumen">
      ${turnos.map((t) => `
        <button class="resumen-linea estado-${t.estado}" data-accion="ir-a" data-id="${t.id}">
          ${esc(t.cliente_nombre)} | ${esc(t.titulo)} | ${hhmm(t.hora_inicio)} a ${hhmm(t.hora_fin)}
        </button>`).join('')}
    </div>`;
}

$('#cal-grilla').addEventListener('click', (evento) => {
  const dia = evento.target.closest('.cal-dia');
  if (dia) return elegirDia(dia.dataset.fecha);

  const boton = evento.target.closest('[data-accion]');
  if (!boton) return;
  if (boton.dataset.accion === 'nuevo') abrirFormulario();
  if (boton.dataset.accion === 'ir-a') {
    // Abre la tarjeta de ese turno y baja hasta ella
    const tarjeta = document.getElementById(`turno-${boton.dataset.id}`);
    if (tarjeta) {
      tarjeta.open = true;
      tarjeta.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
});

$('#btn-anterior').addEventListener('click', () => cambiarMes(-1));
$('#btn-siguiente').addEventListener('click', () => cambiarMes(1));
$('#btn-hoy').addEventListener('click', () => elegirDia(hoy()));

// Al cambiar de mes se elige el día de hoy si cae en ese mes, y si no, el día 1
function cambiarMes(sentido) {
  estado.mes = sumarMeses(estado.mes, sentido);
  estado.seleccionado = primeroDelMes(hoy()) === estado.mes ? hoy() : estado.mes;
  cargarMes();
}

// ---------- Lista de turnos del día ----------

// Muestra los turnos del día elegido o, con el interruptor prendido, los de todo el mes
function dibujarLista() {
  const verMes = $('#ver-mes').checked;
  const fecha = estado.seleccionado;
  $('#titulo-dia').textContent = verMes
    ? `Turnos de ${formatoFecha(estado.mes, { month: 'long' })}`
    : diaYFecha(fecha, true);
  $('#btn-hoy').hidden = fecha === hoy();

  const turnos = verMes
    ? estado.turnos.filter((t) => primeroDelMes(t.fecha) === estado.mes)
    : turnosDe(fecha);
  const vacio = verMes ? 'No hay turnos este mes.' : 'No hay turnos este día.';
  $('#lista-turnos').innerHTML = turnos.length
    ? turnos.map((t) => htmlTarjeta(t, turnos.length === 1)).join('')
    : `<p class="vacio">${vacio}<br>Tocá <strong>+ Turno</strong> para agendar uno.</p>`;
}

$('#ver-mes').addEventListener('change', dibujarLista);

// Una tarjeta que muestra cliente, fecha y horario, y al tocarla se despliega con el detalle
function htmlTarjeta(t, abierta) {
  const whatsapp = linkWhatsApp(t);
  const activo = t.estado === 'programado';
  const etiqueta = activo ? '' : `<span class="etiqueta ${t.estado}">${t.estado}</span>`;

  return `
    <details class="turno estado-${t.estado}" id="turno-${t.id}" ${abierta ? 'open' : ''}>
      <summary>
        <span class="turno-cliente">${esc(t.cliente_nombre)} <span class="turno-fecha">${diaYFecha(t.fecha)}</span>${etiqueta}</span>
        <span class="turno-horario">🕑 ${hhmm(t.hora_inicio)} a ${hhmm(t.hora_fin)}</span>
      </summary>
      <dl class="turno-detalle">
        <dt>Trabajo</dt><dd>${esc(t.titulo)}</dd>
        <dt>Horario</dt><dd>De ${hhmm(t.hora_inicio)} a ${hhmm(t.hora_fin)} (${formatoDuracion(t.duracion_min)})</dd>
        ${t.direccion ? `<dt>Dirección</dt><dd><a href="${linkMapa(t.direccion)}" target="_blank" rel="noopener">📍 ${esc(t.direccion)}</a></dd>` : ''}
        ${t.cliente_telefono ? `<dt>Teléfono</dt><dd>${esc(t.cliente_telefono)}</dd>` : ''}
        ${t.notas ? `<dt>Notas</dt><dd class="turno-notas">${esc(t.notas)}</dd>` : ''}
        <dt>Estado</dt><dd>${t.estado[0].toUpperCase() + t.estado.slice(1)}</dd>
      </dl>
      <div class="acciones">
        ${activo && whatsapp ? `<a class="btn btn-whatsapp" href="${whatsapp}" target="_blank" rel="noopener">Confirmar por WhatsApp</a>` : ''}
        ${t.cliente_telefono ? `<a class="btn" href="tel:${esc(t.cliente_telefono)}">Llamar</a>` : ''}
        ${activo ? `<button class="btn btn-ok" data-accion="realizado" data-id="${t.id}">✓ Realizado</button>` : ''}
        <button class="btn" data-accion="editar" data-id="${t.id}">Editar</button>
        ${activo ? `<button class="btn btn-peligro" data-accion="cancelar" data-id="${t.id}">Cancelar</button>` : ''}
      </div>
    </details>`;
}

const buscarTurno = (id) => estado.turnos.find((t) => t.id === id);

// Cambia el estado de un turno (realizado o cancelado) mandando el turno completo
async function cambiarEstado(id, nuevoEstado) {
  const t = buscarTurno(id);
  await api(`/turnos/${id}`, {
    method: 'PUT',
    body: {
      trabajo_id: t.trabajo_id,
      fecha: t.fecha,
      hora_inicio: hhmm(t.hora_inicio),
      duracion_min: t.duracion_min,
      estado: nuevoEstado,
      notas: t.notas,
    },
  });
}

$('#lista-turnos').addEventListener('click', async (evento) => {
  const boton = evento.target.closest('button[data-accion]');
  if (!boton) return;
  const id = Number(boton.dataset.id);

  if (boton.dataset.accion === 'editar') return abrirFormulario(buscarTurno(id));

  const nuevoEstado = boton.dataset.accion === 'realizado' ? 'realizado' : 'cancelado';
  if (nuevoEstado === 'cancelado' && !confirm('¿Cancelar este turno?')) return;
  boton.disabled = true;
  try {
    await cambiarEstado(id, nuevoEstado);
    avisar(nuevoEstado === 'realizado' ? 'Turno marcado como realizado' : 'Turno cancelado');
    await cargarMes();
  } catch (error) {
    avisar(error.message, true);
    boton.disabled = false;
  }
});

// ---------- Formulario de turno ----------

const NUEVO = '__nuevo';
const dialogo = $('#dlg-turno');

// Opciones de duración: de 30 min a 12 h, cada media hora
for (let min = 30; min <= 720; min += 30) {
  $('#f-duracion').add(new Option(formatoDuracion(min), min));
}

function mostrarError(texto) {
  $('#f-error').textContent = texto;
  $('#f-error').hidden = !texto;
}

async function cargarClientes(seleccionado) {
  const clientes = await api('/clientes');
  const select = $('#f-cliente');
  select.innerHTML = '<option value="">Elegí un cliente…</option>'
    + clientes.map((c) => `<option value="${c.id}">${esc(c.nombre)}${c.telefono ? ` · ${esc(c.telefono)}` : ''}</option>`).join('')
    + `<option value="${NUEVO}">+ Cliente nuevo</option>`;
  select.value = seleccionado ?? '';
  await alCambiarCliente();
}

async function alCambiarCliente(trabajoSeleccionado) {
  const clienteId = $('#f-cliente').value;
  $('#nuevo-cliente').hidden = clienteId !== NUEVO;
  $('#f-cli-nombre').required = clienteId === NUEVO;

  const select = $('#f-trabajo');
  if (!clienteId) {
    select.innerHTML = '<option value="">Primero elegí el cliente</option>';
  } else {
    // Un cliente nuevo todavía no tiene trabajos; si no, se listan los que siguen abiertos
    const trabajos = clienteId === NUEVO
      ? []
      : (await api(`/trabajos?cliente_id=${clienteId}`)).filter((t) => t.estado === 'pendiente' || t.estado === 'en_curso');
    select.innerHTML = trabajos.map((t) => `<option value="${t.id}">${esc(t.titulo)}</option>`).join('')
      + `<option value="${NUEVO}">+ Trabajo nuevo</option>`;
    select.value = trabajoSeleccionado ?? (trabajos.length ? trabajos[0].id : NUEVO);
  }
  alCambiarTrabajo();
}

function alCambiarTrabajo() {
  const esNuevo = $('#f-trabajo').value === NUEVO;
  $('#nuevo-trabajo').hidden = !esNuevo;
  $('#f-tra-titulo').required = esNuevo;
}

$('#f-cliente').addEventListener('change', () => alCambiarCliente().catch((e) => mostrarError(e.message)));
$('#f-trabajo').addEventListener('change', alCambiarTrabajo);

async function abrirFormulario(turno = null) {
  estado.editando = turno;
  $('#form-turno').reset();
  mostrarError('');

  $('#form-titulo').textContent = turno ? 'Editar turno' : 'Nuevo turno';
  $('#bloque-elegir').hidden = Boolean(turno);
  $('#f-fijo').hidden = !turno;
  $('#campo-estado').hidden = !turno;
  // Al editar no se elige cliente ni trabajo, así que esos campos dejan de ser obligatorios
  $('#f-cliente').required = !turno;
  $('#f-trabajo').required = !turno;

  if (turno) {
    $('#f-fijo').innerHTML = `<strong>${esc(turno.cliente_nombre)}</strong><br>${esc(turno.titulo)}`;
    $('#f-fecha').value = turno.fecha;
    $('#f-hora').value = hhmm(turno.hora_inicio);
    $('#f-duracion').value = turno.duracion_min;
    $('#f-estado').value = turno.estado;
    $('#f-notas').value = turno.notas || '';
    $('#nuevo-cliente').hidden = true;
    $('#nuevo-trabajo').hidden = true;
    $('#f-cli-nombre').required = false;
    $('#f-tra-titulo').required = false;
  } else {
    $('#f-fecha').value = estado.seleccionado;
    $('#f-hora').value = '08:00';
    $('#f-duracion').value = 120;
    try {
      await cargarClientes();
    } catch (error) {
      mostrarError(`No se pudieron cargar los clientes: ${error.message}`);
    }
  }
  dialogo.showModal();
}

$('#btn-nuevo').addEventListener('click', () => abrirFormulario());
$('#btn-cerrar').addEventListener('click', () => dialogo.close());

$('#form-turno').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  mostrarError('');
  const guardar = $('#btn-guardar');
  guardar.disabled = true;

  try {
    const t = estado.editando;
    let trabajoId = t ? t.trabajo_id : $('#f-trabajo').value;

    if (!t) {
      // Si hace falta, primero se crea el cliente y después el trabajo.
      // Si después el turno falla (por ejemplo, porque se superpone), los selects quedan
      // apuntando a lo recién creado, para no duplicarlo al volver a guardar.
      let clienteId = $('#f-cliente').value;
      if (clienteId === NUEVO) {
        const cliente = await api('/clientes', {
          method: 'POST',
          body: { nombre: $('#f-cli-nombre').value, telefono: $('#f-cli-telefono').value, direccion: $('#f-cli-direccion').value },
        });
        clienteId = String(cliente.id);
        await cargarClientes(clienteId);
      }
      if (trabajoId === NUEVO) {
        const trabajo = await api('/trabajos', {
          method: 'POST',
          body: { cliente_id: Number(clienteId), titulo: $('#f-tra-titulo').value, direccion: $('#f-tra-direccion').value },
        });
        trabajoId = String(trabajo.id);
        await alCambiarCliente(trabajoId);
      }
    }

    const datos = {
      trabajo_id: Number(trabajoId),
      fecha: $('#f-fecha').value,
      hora_inicio: $('#f-hora').value,
      duracion_min: Number($('#f-duracion').value),
      estado: t ? $('#f-estado').value : 'programado',
      notas: $('#f-notas').value,
    };
    await api(t ? `/turnos/${t.id}` : '/turnos', { method: t ? 'PUT' : 'POST', body: datos });

    dialogo.close();
    avisar(t ? 'Turno actualizado' : 'Turno agendado');
    // Ir al día del turno (si es de otro mes, cambia el calendario)
    estado.seleccionado = datos.fecha;
    estado.mes = primeroDelMes(datos.fecha);
    await cargarMes();
  } catch (error) {
    mostrarError(error.message);
  } finally {
    guardar.disabled = false;
  }
});

// ---------- Inicio ----------
estado.seleccionado = hoy();
estado.mes = primeroDelMes(estado.seleccionado);
cargarMes();
