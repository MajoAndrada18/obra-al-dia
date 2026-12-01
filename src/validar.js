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

module.exports = { ErrorValidacion, texto, entero, fecha, hora, opcion };
