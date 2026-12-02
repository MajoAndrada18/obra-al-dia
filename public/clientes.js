// Obra al día: lista de clientes con buscador
// Usa las funciones de comun.js

// Texto corto con la actividad del cliente, ej: "2 trabajos · último 3/12 · próximo 9/12"
function resumenActividad(c) {
  const partes = [c.cantidad_trabajos === 1 ? '1 trabajo' : `${c.cantidad_trabajos} trabajos`];
  if (c.ultimo_turno) partes.push(`último ${fechaCorta(c.ultimo_turno)}`);
  if (c.proximo_turno) partes.push(`próximo ${fechaCorta(c.proximo_turno)}`);
  return partes.join(' · ');
}

function htmlCliente(c) {
  return `
    <a class="fila-cliente" href="cliente.html?id=${c.id}">
      <span class="fila-nombre">${esc(c.nombre)}</span>
      ${c.telefono ? `<span class="fila-dato">${icono('telefono')} ${esc(c.telefono)}</span>` : ''}
      ${c.direccion ? `<span class="fila-dato">${icono('pin')} ${esc(c.direccion)}</span>` : ''}
      <span class="fila-actividad">${resumenActividad(c)}</span>
    </a>`;
}

// Cada búsqueda lleva un número: si llega la respuesta de una búsqueda vieja
// (porque se siguió escribiendo), se descarta.
let numeroBusqueda = 0;

async function cargarClientes() {
  const texto = $('#buscar').value.trim();
  const numero = ++numeroBusqueda;
  try {
    const clientes = await api(`/clientes${texto ? `?buscar=${encodeURIComponent(texto)}` : ''}`);
    if (numero !== numeroBusqueda) return;

    $('#cantidad').textContent = texto
      ? `${clientes.length} resultado${clientes.length === 1 ? '' : 's'} para "${texto}"`
      : `${clientes.length} cliente${clientes.length === 1 ? '' : 's'}`;
    $('#lista-clientes').innerHTML = clientes.length
      ? clientes.map(htmlCliente).join('')
      : `<p class="vacio">${texto ? 'No se encontró ningún cliente.' : 'Todavía no hay clientes.'}<br>Tocá <strong>+ Cliente</strong> para agregar uno.</p>`;
  } catch (error) {
    $('#lista-clientes').innerHTML = `<p class="vacio">No se pudieron cargar los clientes: ${esc(error.message)}</p>`;
  }
}

// Busca mientras se escribe, esperando a que se deje de tipear un momento
let esperaBusqueda;
$('#buscar').addEventListener('input', () => {
  clearTimeout(esperaBusqueda);
  esperaBusqueda = setTimeout(cargarClientes, 250);
});

// ---------- Cliente nuevo ----------

const dialogo = $('#dlg-cliente');

$('#btn-nuevo').addEventListener('click', () => {
  $('#form-cliente').reset();
  $('#f-error').hidden = true;
  dialogo.showModal();
});
$('#btn-cerrar').addEventListener('click', () => dialogo.close());

$('#form-cliente').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  $('#btn-guardar').disabled = true;
  try {
    const cliente = await api('/clientes', {
      method: 'POST',
      body: {
        nombre: $('#f-nombre').value,
        telefono: $('#f-telefono').value,
        direccion: $('#f-direccion').value,
        notas: $('#f-notas').value,
      },
    });
    // Ir directo a la ficha del cliente nuevo
    location.href = `cliente.html?id=${cliente.id}`;
  } catch (error) {
    $('#f-error').textContent = error.message;
    $('#f-error').hidden = false;
    $('#btn-guardar').disabled = false;
  }
});

// ---------- Inicio ----------
cargarClientes();
// Con ?nuevo=1 (el acceso rápido del inicio) se abre directamente el formulario de cliente nuevo
if (new URLSearchParams(location.search).get('nuevo')) $('#btn-nuevo').click();
// En la compu se puede escribir directo; en el celular no, para que no salte el teclado
if (matchMedia('(min-width: 700px)').matches) $('#buscar').focus();
