// Obra al día: inicio. Lo del día de un vistazo: turnos, cobros y presupuestos sin respuesta.
// Usa las funciones de comun.js

const DIAS_PROXIMOS = 7;
const MAX_EN_LISTA = 3; // en el inicio se muestran pocos; el resto está en su pantalla

function saludo(nombre) {
  const hora = Number(new Date().toLocaleString('es-AR', { timeZone: ZONA, hour: 'numeric', hourCycle: 'h23' }));
  const momento = hora < 13 ? 'Buen día' : hora < 20 ? 'Buenas tardes' : 'Buenas noches';
  const primerNombre = (nombre || '').trim().split(/\s+/)[0];
  return primerNombre ? `${momento}, ${primerNombre}` : momento;
}

// "hace 5 días", "ayer", "hoy"
function haceCuanto(fecha) {
  const dias = Math.round((aFecha(hoy()) - aFecha(fecha)) / 86400000);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'ayer';
  return `hace ${dias} días`;
}

// ---------- Turnos ----------

function htmlTurnoDeHoy(t) {
  const whatsapp = t.estado === 'programado' ? linkConfirmacion(t) : null;
  return `
    <article class="tarjeta-hoy estado-${t.estado}">
      <div class="tarjeta-hoy-hora">
        <strong>${hhmm(t.hora_inicio)}</strong>
        <span>${hhmm(t.hora_fin)}</span>
      </div>
      <div class="tarjeta-hoy-cuerpo">
        <a class="tarjeta-hoy-cliente" href="cliente.html?id=${t.cliente_id}">${esc(t.cliente_nombre)}</a>
        <a class="suave" href="trabajo.html?id=${t.trabajo_id}">${esc(t.titulo)}</a>
        ${t.estado === 'programado' ? '' : `<span class="etiqueta ${t.estado}">${t.estado}</span>`}
        <div class="acciones acciones-hoy">
          ${t.direccion ? `<a class="btn btn-chico" href="${linkMapa(t.direccion)}" target="_blank" rel="noopener">${icono('pin')} Cómo llegar</a>` : ''}
          ${whatsapp ? `<a class="btn btn-chico btn-whatsapp" href="${whatsapp}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
          ${t.cliente_telefono ? `<a class="btn btn-chico" href="tel:${esc(t.cliente_telefono)}">Llamar</a>` : ''}
        </div>
      </div>
    </article>`;
}

function dibujarTurnos(turnos) {
  const diaDeHoy = hoy();
  const activos = turnos.filter((t) => t.estado !== 'cancelado');
  const deHoy = activos.filter((t) => t.fecha === diaDeHoy);
  const proximos = activos.filter((t) => t.fecha > diaDeHoy && t.estado === 'programado');

  $('#turnos-hoy').innerHTML = deHoy.length
    ? deHoy.map(htmlTurnoDeHoy).join('')
    : `<p class="vacio vacio-chico">No tenés turnos hoy.${proximos.length
      ? ` El próximo es el <a href="agenda.html?fecha=${proximos[0].fecha}">${diaYFecha(proximos[0].fecha, true)}</a>.`
      : ''}</p>`;

  $('#proximos').innerHTML = proximos.length
    ? `<ul class="lista-simple">${proximos.map((t) => `
        <li>
          <a href="agenda.html?fecha=${t.fecha}">
            <span class="lista-simple-fecha">${diaYFecha(t.fecha)} · ${hhmm(t.hora_inicio)}</span>
            <span class="lista-simple-texto"><strong>${esc(t.cliente_nombre)}</strong> · ${esc(t.titulo)}</span>
          </a>
        </li>`).join('')}</ul>`
    : `<p class="suave">Sin turnos en los próximos ${DIAS_PROXIMOS} días.</p>`;
}

// ---------- Cobros ----------

function dibujarCobros({ total_adeudado: total, deudas }) {
  if (!deudas.length) {
    $('#cobrar').innerHTML = '<p class="suave">Nadie te debe nada ✓</p>';
    return;
  }
  const resto = deudas.length - MAX_EN_LISTA;
  $('#cobrar').innerHTML = `
    <a class="total-chico" href="cobros.html">
      <span>Te deben</span>
      <strong>${formatoPlata(total)}</strong>
    </a>
    <ul class="lista-simple">${deudas.slice(0, MAX_EN_LISTA).map((d) => `
      <li>
        <a href="trabajo.html?id=${d.trabajo_id}">
          <span class="lista-simple-texto"><strong>${esc(d.cliente_nombre)}</strong> · ${esc(d.titulo)}</span>
          <span class="lista-simple-monto">${formatoPlata(d.saldo)}</span>
        </a>
      </li>`).join('')}</ul>
    ${resto > 0 ? `<a class="ver-mas" href="cobros.html">y ${resto} más ›</a>` : ''}`;
}

// ---------- Presupuestos sin respuesta ----------

function dibujarPendientes(pendientes) {
  if (!pendientes.length) {
    $('#pendientes').innerHTML = '<p class="suave">No hay presupuestos esperando respuesta.</p>';
    return;
  }
  $('#pendientes').innerHTML = `<ul class="lista-simple">${pendientes.map((p) => `
    <li>
      <a href="presupuesto.html?id=${p.id}">
        <span class="lista-simple-texto">
          <strong>${esc(p.cliente_nombre)}</strong> · ${numeroPresupuesto(p)}
          <span class="suave">${p.estado_actual === 'vencido'
            ? `<span class="falta">venció el ${fechaCorta(p.vence_el)}</span>`
            : `enviado ${p.enviado_en ? haceCuanto(p.enviado_en.slice(0, 10)) : ''}`}</span>
        </span>
        <span class="lista-simple-monto">${formatoPlata(p.total)}</span>
      </a>
    </li>`).join('')}</ul>`;
}

// ---------- Inicio ----------

async function cargar() {
  const diaDeHoy = hoy();
  $('#fecha-hoy').textContent = formatoFecha(diaDeHoy, { weekday: 'long', day: 'numeric', month: 'long' });

  // Cada parte se carga por separado: si una falla, las otras se muestran igual
  const partes = [
    api('/auth/yo').then((u) => { $('#saludo').textContent = saludo(u.nombre); }),
    api(`/turnos?desde=${diaDeHoy}&hasta=${sumarDias(diaDeHoy, DIAS_PROXIMOS)}`).then(dibujarTurnos),
    api('/cobros/deudas').then(dibujarCobros),
    api('/presupuestos/pendientes').then(dibujarPendientes),
  ];
  const resultados = await Promise.allSettled(partes);
  const error = resultados.find((r) => r.status === 'rejected');
  if (error) avisar(`No se pudo cargar todo: ${error.reason.message}`, true);
}

cargar();
