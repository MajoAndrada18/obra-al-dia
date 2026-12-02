// Pasa un monto a letras, como en los recibos: 150000.5 → "ciento cincuenta mil pesos con 50/100"

const UNIDADES = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve',
  'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve',
  'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete',
  'veintiocho', 'veintinueve'];
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const CENTENAS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos',
  'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

// De 0 a 999
function hasta999(n) {
  if (n === 100) return 'cien';
  const c = Math.floor(n / 100);
  const resto = n % 100;
  let texto = CENTENAS[c];
  if (resto) {
    const dos = resto < 30
      ? UNIDADES[resto]
      : DECENAS[Math.floor(resto / 10)] + (resto % 10 ? ` y ${UNIDADES[resto % 10]}` : '');
    texto = texto ? `${texto} ${dos}` : dos;
  }
  return texto;
}

// "uno" se acorta delante de un sustantivo: "veintiún mil", "un millón", "treinta y un pesos"
const acortar = (texto) => texto.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');

// Número entero a letras (hasta 999.999.999.999)
function enteroALetras(n) {
  if (n === 0) return 'cero';
  const millones = Math.floor(n / 1e6);
  const miles = Math.floor((n % 1e6) / 1000);
  const resto = n % 1000;
  const partes = [];

  if (millones) {
    partes.push(millones === 1 ? 'un millón' : `${acortar(enteroALetras(millones))} millones`);
  }
  if (miles) {
    partes.push(miles === 1 ? 'mil' : `${acortar(hasta999(miles))} mil`);
  }
  if (resto) partes.push(hasta999(resto));
  return partes.join(' ');
}

function montoEnLetras(monto) {
  const centavos = Math.round(Number(monto) * 100);
  const pesos = Math.floor(centavos / 100);
  const resto = centavos % 100;

  let texto = pesos === 1 ? 'un peso' : `${acortar(enteroALetras(pesos))} pesos`;
  // "un millón de pesos", "dos millones de pesos" (cuando no sigue nada después de "millón")
  texto = texto.replace(/(millón|millones) pesos$/, '$1 de pesos');
  if (resto) texto += ` con ${String(resto).padStart(2, '0')}/100`;
  return texto;
}

module.exports = { montoEnLetras, enteroALetras };
