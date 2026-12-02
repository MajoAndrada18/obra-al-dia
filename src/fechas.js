// La fecha de hoy en Tucumán, como 'AAAA-MM-DD'.
// Se calcula acá y no con CURDATE() de MySQL, porque el servidor de la base
// puede estar en otra zona horaria (por ejemplo, en UTC si se publica en la nube).
function hoy() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Tucuman' });
}

module.exports = { hoy };
