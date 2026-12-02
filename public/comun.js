// Obra al día: funciones que usan todas las pantallas

const ZONA = 'America/Argentina/Tucuman';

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

// "2/12/2026"
function fechaCorta(texto) {
  const d = aFecha(texto);
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`;
}

function formatoDuracion(minutos) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

const hhmm = (hora) => hora.slice(0, 5);

// ---------- Números ----------

// "$ 17.000,50"
const formatoPlata = (n) => Number(n).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });

// "2,5" (hasta 2 decimales, con coma)
const formatoNumero = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });

// "8 h" o "2,5 h"
const formatoHoras = (h) => `${formatoNumero(h)} h`;

// Lee un número escrito como se escribe en Argentina. Vacío → null; si no es un número → NaN.
//   "2,5" → 2.5   "1.500" → 1500   "1.500,50" → 1500.5   "2.5" → 2.5
function leerNumero(texto) {
  let limpio = String(texto ?? '').trim().replace(/\s|\$/g, '');
  if (limpio === '') return null;
  if (limpio.includes(',')) {
    // Con coma: la coma es el decimal y los puntos son de miles
    limpio = limpio.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(limpio)) {
    // Solo puntos agrupando de a tres cifras ("1.500", "12.000.000"): son de miles
    limpio = limpio.replace(/\./g, '');
  }
  return /^-?\d+(\.\d+)?$/.test(limpio) ? Number(limpio) : NaN;
}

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

let temporizadorAviso;
function avisar(texto, esError = false) {
  const aviso = $('#aviso');
  aviso.textContent = texto;
  aviso.classList.toggle('error-aviso', esError);
  aviso.hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { aviso.hidden = true; }, esError ? 6000 : 3000);
}

const ESTADOS_PRESUPUESTO = {
  borrador: 'Borrador',
  enviado: 'Enviado',
  aceptado: 'Aceptado',
  rechazado: 'Rechazado',
  reemplazado: 'Reemplazado',
  vencido: 'Vencido',
};

// "N° 015" o "N° 015 · versión 2"
function numeroPresupuesto(p) {
  return `N° ${String(p.numero).padStart(3, '0')}${p.version > 1 ? ` · versión ${p.version}` : ''}`;
}

// Achica una imagen en el navegador antes de subirla (para fotos y logo).
// Devuelve un Blob JPEG, o PNG si se pide (para no perder la transparencia de un logo).
async function achicarImagen(archivo, { ladoMaximo = 1600, tipo = 'image/jpeg', calidad = 0.8 } = {}) {
  let imagen;
  try {
    // "from-image" respeta la orientación con la que se sacó la foto (vertical u horizontal)
    imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`No se pudo leer "${archivo.name}". ¿Es una imagen?`);
  }
  const escala = Math.min(1, ladoMaximo / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();
  return new Promise((resolver, rechazar) => {
    lienzo.toBlob(
      (blob) => (blob ? resolver(blob) : rechazar(new Error('No se pudo procesar la imagen'))),
      tipo,
      calidad
    );
  });
}

const ESTADOS_TRABAJO = {
  pendiente: 'Pendiente',
  en_curso: 'En curso',
  terminado: 'Terminado',
  cancelado: 'Cancelado',
};

const MEDIOS_PAGO = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  mercado_pago: 'Mercado Pago',
  otro: 'Otro',
};

// ---------- Compartir PDF (presupuestos y recibos) ----------

// ¿El navegador puede mandar archivos al menú de compartir? (celulares sí; la mayoría de las compus no)
const puedeCompartirArchivos = Boolean(
  navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] })
);

async function obtenerPDF(url) {
  const respuesta = await fetch(url);
  if (respuesta.status === 401) {
    location.replace('/login.html');
    throw new Error('Tenés que ingresar de nuevo');
  }
  if (!respuesta.ok) throw new Error('No se pudo generar el PDF');
  const nombre = /filename="([^"]+)"/.exec(respuesta.headers.get('Content-Disposition') || '')?.[1] || 'documento.pdf';
  return new File([await respuesta.blob()], nombre, { type: 'application/pdf' });
}

function descargarArchivo(archivo) {
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = archivo.name;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Algunos celulares (sobre todo iPhone) solo dejan compartir justo después de tocar un botón,
// y armar el PDF tarda un poco. En ese caso se muestra una ventanita con un segundo botón que comparte al instante.
function compartirConSegundoToque(archivo) {
  return new Promise((resolver) => {
    const dialogo = document.createElement('dialog');
    dialogo.innerHTML = `
      <div class="form-dialogo">
        <h2>El PDF está listo</h2>
        <p>Tocá el botón para elegir WhatsApp y el contacto.</p>
        <div class="botones">
          <button type="button" class="btn" data-cancelar>Cancelar</button>
          <button type="button" class="btn btn-principal" data-compartir>Compartir PDF</button>
        </div>
      </div>`;
    document.body.append(dialogo);
    let resultado = 'cancelado';
    dialogo.addEventListener('close', () => {
      dialogo.remove();
      resolver(resultado);
    });
    dialogo.querySelector('[data-cancelar]').addEventListener('click', () => dialogo.close());
    dialogo.querySelector('[data-compartir]').addEventListener('click', async () => {
      try {
        await navigator.share({ files: [archivo], title: archivo.name });
        resultado = 'compartido';
      } catch (error) {
        if (error.name !== 'AbortError') {
          descargarArchivo(archivo);
          resultado = 'descargado';
        }
      }
      dialogo.close();
    });
    dialogo.showModal();
  });
}

// Comparte un PDF por el menú del celular, o lo descarga en la compu.
// Devuelve 'compartido', 'descargado' o 'cancelado'.
async function compartirPDF(url) {
  const archivo = await obtenerPDF(url);
  if (!puedeCompartirArchivos) {
    descargarArchivo(archivo);
    return 'descargado';
  }
  try {
    await navigator.share({ files: [archivo], title: archivo.name });
    return 'compartido';
  } catch (error) {
    if (error.name === 'AbortError') return 'cancelado'; // cerró el menú sin elegir nada
    if (error.name === 'NotAllowedError') return compartirConSegundoToque(archivo);
    descargarArchivo(archivo); // cualquier otro problema: al menos que lo tenga descargado
    return 'descargado';
  }
}

// ---------- WhatsApp, teléfono y mapa ----------

// Arma el número para WhatsApp de un teléfono argentino.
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

// Link para abrir un chat de WhatsApp, con un mensaje ya escrito si se pasa texto
function linkWhatsApp(telefono, texto = '') {
  const numero = numeroWhatsApp(telefono);
  if (!numero) return null;
  return `https://wa.me/${numero}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
}

// Confirmación de un turno por WhatsApp (la usan la agenda y el inicio)
function mensajeConfirmacion(t) {
  const lugar = t.direccion ? `, en ${t.direccion}` : '';
  return `Hola ${t.cliente_nombre}! Te confirmo el turno para "${t.titulo}" el ${diaYFecha(t.fecha, true)} `
    + `a las ${hhmm(t.hora_inicio)} hs${lugar}. Cualquier cosa avisame. ¡Gracias!`;
}

const linkConfirmacion = (t) => linkWhatsApp(t.cliente_telefono, mensajeConfirmacion(t));

function linkMapa(direccion) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`;
}

// ---------- Íconos ----------
// Dibujos simples de trazo: toman el color del texto, así se ven bien en los dos temas
// y iguales en cualquier celular (los emojis cambian según la marca del teléfono).
const ICONOS = {
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  telefono: '<path d="M5 3.5h3.2l1.6 4-2 1.3a11 11 0 0 0 5.4 5.4l1.3-2 4 1.6V17a2 2 0 0 1-2 2A15.5 15.5 0 0 1 3 5.5a2 2 0 0 1 2-2z"/>',
  reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  compartir: '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12"/>',
  descargar: '<path d="M12 3v12M7.5 10.5 12 15l4.5-4.5"/><path d="M5 17v1.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V17"/>',
  rayo: '<path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
};

function icono(nombre) {
  return `<svg class="icono icono-chico" viewBox="0 0 24 24" aria-hidden="true">${ICONOS[nombre]}</svg>`;
}

// Ícono para el botón de compartir o descargar, según lo que pueda hacer el dispositivo
const iconoCompartir = () => icono(puedeCompartirArchivos ? 'compartir' : 'descargar');

// ---------- Tema (normal o eléctrico) ----------
// El tema se guarda en este navegador. Cada página lo aplica en el <head>,
// antes de dibujarse, para que no se vea un instante con el tema equivocado.

function cambiarTema() {
  const electrico = document.documentElement.classList.toggle('tema-electrico');
  localStorage.setItem('tema', electrico ? 'electrico' : 'normal');
  actualizarBotonTema();
}

function actualizarBotonTema() {
  const boton = $('#btn-tema');
  if (!boton) return;
  const electrico = document.documentElement.classList.contains('tema-electrico');
  boton.innerHTML = icono(electrico ? 'sol' : 'rayo');
  boton.title = electrico ? 'Volver al tema normal' : 'Cambiar al tema eléctrico';
  boton.setAttribute('aria-label', boton.title);
}

// El botón va en la barra, al lado de "Salir"
if ($('#btn-salir')) {
  const boton = document.createElement('button');
  boton.id = 'btn-tema';
  boton.className = 'btn-salir btn-tema';
  boton.addEventListener('click', cambiarTema);
  $('#btn-salir').before(boton);
  actualizarBotonTema();
}

// ---------- Barra superior ----------

$('#btn-salir')?.addEventListener('click', async () => {
  await fetch('/api/auth/salir', { method: 'POST' }).catch(() => {});
  location.replace('/login.html');
});
