// Partes compartidas de los PDF (presupuestos y recibos).
// Las medidas están en puntos (1 cm ≈ 28,35 pt). Una hoja A4 mide 595 × 842 pt.

const MARGEN = 50;
const ANCHO = 595 - MARGEN * 2; // ancho útil de la hoja
const COLOR = '#1f5fbf';        // el azul de la app
const GRIS = '#5f6b7a';
const GRIS_CLARO = '#eef1f5';
const BORDE = '#d8dde3';

const plata = (n) => Number(n).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
const numero = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const conCeros = (n, cifras = 3) => String(n).padStart(cifras, '0');

// Texto sin tildes ni símbolos, para nombres de archivo que anden en cualquier celular
const paraArchivo = (texto) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

// Logo a la izquierda y datos del electricista a la derecha, con una línea de color abajo
function dibujarEncabezado(doc, config, rutaLogo) {
  let altoLogo = 0;
  if (rutaLogo) {
    try {
      doc.image(rutaLogo, MARGEN, MARGEN, { fit: [120, 70] });
      altoLogo = 70;
    } catch {
      // Si el archivo del logo está dañado, el PDF sale igual, sin logo
    }
  }
  const xDatos = MARGEN + 200;
  const anchoDatos = ANCHO - 200;
  doc.font('Helvetica-Bold').fontSize(14).fillColor('#000')
    .text(config.nombre || 'Completá tus datos en Ajustes', xDatos, MARGEN, { width: anchoDatos, align: 'right' });
  doc.font('Helvetica').fontSize(9).fillColor(GRIS);
  const datos = [
    config.telefono && `Tel.: ${config.telefono}`,
    config.email,
    config.matricula && `Matrícula: ${config.matricula}`,
    config.cuit && `CUIT: ${config.cuit}`,
  ].filter(Boolean);
  for (const linea of datos) doc.text(linea, xDatos, doc.y + 1, { width: anchoDatos, align: 'right' });

  doc.y = Math.max(doc.y, MARGEN + altoLogo) + 14;
  doc.moveTo(MARGEN, doc.y).lineTo(MARGEN + ANCHO, doc.y).lineWidth(2).strokeColor(COLOR).stroke();
  doc.y += 14;
}

// Texto chico centrado al pie de cada hoja. Hay que crear el documento con bufferPages: true.
function dibujarPies(doc, textoDeHoja) {
  const rango = doc.bufferedPageRange();
  for (let i = 0; i < rango.count; i++) {
    doc.switchToPage(rango.start + i);
    // Se escribe dentro del margen inferior: sin bajar el margen, PDFKit agregaría una hoja nueva
    const margenInferior = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.font('Helvetica').fontSize(8).fillColor(GRIS)
      .text(textoDeHoja(i + 1, rango.count), MARGEN, doc.page.height - MARGEN + 10, { width: ANCHO, align: 'center', lineBreak: false });
    doc.page.margins.bottom = margenInferior;
  }
}

module.exports = {
  MARGEN, ANCHO, COLOR, GRIS, GRIS_CLARO, BORDE,
  plata, numero, conCeros, paraArchivo, dibujarEncabezado, dibujarPies,
};
