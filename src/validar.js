// Validaciones simples de los datos que llegan en el body.
// Si algo está mal, se lanza un ErrorValidacion y el manejador de errores responde 400.

class ErrorValidacion extends Error {
  constructor(mensaje) {
    super(mensaje);
    this.status = 400;
  }
}

function texto(valor, campo, { requerido = false, max = 255 } = {}) {
  if (valor === undefined || valor === null || String(valor).trim() === '') {
    if (requerido) throw new ErrorValidacion(`El campo "${campo}" es obligatorio`);
    return null;
  }
  const limpio = String(valor).trim();
  if (limpio.length > max) throw new ErrorValidacion(`El campo "${campo}" admite hasta ${max} caracteres`);
  return limpio;
}

function entero(valor, campo, { requerido = false, min, max } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (requerido) throw new ErrorValidacion(`El campo "${campo}" es obligatorio`);
    return null;
  }
  const numero = Number(valor);
  if (!Number.isInteger(numero)) throw new ErrorValidacion(`El campo "${campo}" tiene que ser un número entero`);
  if (min !== undefined && numero < min) throw new ErrorValidacion(`El campo "${campo}" tiene que ser al menos ${min}`);
  if (max !== undefined && numero > max) throw new ErrorValidacion(`El campo "${campo}" puede ser como máximo ${max}`);
  return numero;
}

// Pasa un número escrito como en Argentina a formato de JavaScript (igual que leerNumero en comun.js):
//   "2,5" → "2.5"   "1.500" → "1500"   "1.500,50" → "1500.50"   "2.5" → "2.5"
function normalizarNumero(texto) {
  let limpio = texto.trim().replace(/\s|\$/g, '');
  if (limpio.includes(',')) {
    limpio = limpio.replace(/\./g, '').replace(',', '.'); // con coma: la coma es el decimal
  } else if (/^\d{1,3}(\.\d{3})+$/.test(limpio)) {
    limpio = limpio.replace(/\./g, ''); // solo puntos agrupando de a tres cifras: son de miles
  }
  return limpio;
}

// Número con hasta 2 decimales (cantidades, precios, horas, montos).
// Si viene como texto, se lee como se escribe en Argentina ("1.500,50").
function decimal(valor, campo, { requerido = false, min, max } = {}) {
  if (valor === undefined || valor === null || String(valor).trim() === '') {
    if (requerido) throw new ErrorValidacion(`El campo "${campo}" es obligatorio`);
    return null;
  }
  const numero = typeof valor === 'number' ? valor : Number(normalizarNumero(String(valor)));
  if (!Number.isFinite(numero)) throw new ErrorValidacion(`El campo "${campo}" tiene que ser un número`);
  // Se compara con un margen chico porque, por ejemplo, 0.1 * 100 da 10.000000000000002
  if (Math.abs(numero * 100 - Math.round(numero * 100)) > 1e-6) {
    throw new ErrorValidacion(`El campo "${campo}" admite hasta 2 decimales`);
  }
  if (min !== undefined && numero < min) throw new ErrorValidacion(`El campo "${campo}" tiene que ser al menos ${min}`);
  if (max !== undefined && numero > max) throw new ErrorValidacion(`El campo "${campo}" puede ser como máximo ${max}`);
  return numero;
}

function fecha(valor, campo, { requerido = false } = {}) {
  if (!valor) {
    if (requerido) throw new ErrorValidacion(`El campo "${campo}" es obligatorio`);
    return null;
  }
  // Formato AAAA-MM-DD y que sea una fecha real (no 2026-02-31)
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(Date.parse(`${valor}T00:00:00Z`))
    && new Date(`${valor}T00:00:00Z`).toISOString().startsWith(valor);
  if (!ok) throw new ErrorValidacion(`El campo "${campo}" tiene que ser una fecha AAAA-MM-DD`);
  return valor;
}

function hora(valor, campo, { requerido = false } = {}) {
  if (!valor) {
    if (requerido) throw new ErrorValidacion(`El campo "${campo}" es obligatorio`);
    return null;
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(valor)) throw new ErrorValidacion(`El campo "${campo}" tiene que ser una hora HH:MM`);
  return valor;
}

function opcion(valor, campo, opciones, { requerido = false } = {}) {
  if (!valor) {
    if (requerido) throw new ErrorValidacion(`El campo "${campo}" es obligatorio`);
    return null;
  }
  if (!opciones.includes(valor)) throw new ErrorValidacion(`El campo "${campo}" tiene que ser uno de: ${opciones.join(', ')}`);
  return valor;
}

module.exports = { ErrorValidacion, texto, entero, decimal, fecha, hora, opcion };
