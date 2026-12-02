// Obra al día: ajustes (datos del electricista para los presupuestos)
// Usa las funciones de comun.js

const CAMPOS = ['nombre', 'telefono', 'email', 'matricula', 'cuit', 'validez_dias', 'forma_pago_defecto', 'notas_defecto'];

function mostrarLogo(tieneLogo) {
  // El "?v=" con la hora evita que el navegador muestre el logo anterior guardado
  $('#logo-vista').innerHTML = tieneLogo
    ? `<img src="/api/configuracion/logo?v=${Date.now()}" alt="Tu logo">`
    : '<span class="suave">Sin logo</span>';
  $('#btn-quitar-logo').hidden = !tieneLogo;
}

async function cargar() {
  try {
    const config = await api('/configuracion');
    for (const campo of CAMPOS) $(`#${campo}`).value = config[campo] ?? '';
    $('#cobra_iva').checked = config.cobra_iva;
    mostrarLogo(config.tiene_logo);
  } catch (error) {
    avisar(error.message, true);
  }
}

$('#form-config').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const boton = $('#btn-guardar');
  boton.disabled = true;
  $('#error').hidden = true;
  try {
    const datos = Object.fromEntries(CAMPOS.map((campo) => [campo, $(`#${campo}`).value]));
    datos.cobra_iva = $('#cobra_iva').checked;
    await api('/configuracion', { method: 'PUT', body: datos });
    avisar('Ajustes guardados');
  } catch (error) {
    $('#error').textContent = error.message;
    $('#error').hidden = false;
  } finally {
    boton.disabled = false;
  }
});

// ---------- Logo ----------

$('#input-logo').addEventListener('change', async (evento) => {
  const archivo = evento.target.files[0];
  evento.target.value = '';
  if (!archivo) return;
  try {
    // Un logo no necesita ser grande: 600 px alcanzan para el PDF. Si es PNG, se mantiene PNG (transparencia).
    const tipo = archivo.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const imagen = await achicarImagen(archivo, { ladoMaximo: 600, tipo, calidad: 0.9 });
    const respuesta = await fetch('/api/configuracion/logo', {
      method: 'POST',
      headers: { 'Content-Type': tipo },
      body: imagen,
    });
    if (respuesta.status === 401) return location.replace('/login.html');
    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) throw new Error(datos.error || `Error ${respuesta.status}`);
    mostrarLogo(true);
    avisar('Logo actualizado');
  } catch (error) {
    avisar(error.message, true);
  }
});

$('#btn-quitar-logo').addEventListener('click', async () => {
  if (!confirm('¿Quitar el logo? Los presupuestos van a salir sin logo.')) return;
  try {
    await api('/configuracion/logo', { method: 'DELETE' });
    mostrarLogo(false);
    avisar('Logo quitado');
  } catch (error) {
    avisar(error.message, true);
  }
});

cargar();
