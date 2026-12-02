// La fecha de hoy en Tucumán, como 'AAAA-MM-DD'.
// Se calcula acá y no con CURDATE() de MySQL, porque el servidor de la base
// puede estar en otra zona horaria (por ejemplo, en UTC si se publica en la nube).
function hoy() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Tucuman' });
}

// Suma días a una fecha 'AAAA-MM-DD' (se usa el mediodía UTC para que la zona horaria no corra el día)
function sumarDias(fecha, dias) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// "17/12/2026"
function fechaCorta(fecha) {
  const [anio, mes, dia] = fecha.split('-');
  return `${Number(dia)}/${Number(mes)}/${anio}`;
}

module.exports = { hoy, sumarDias, fechaCorta };
