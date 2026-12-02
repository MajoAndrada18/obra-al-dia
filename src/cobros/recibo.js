// Arma el PDF del recibo de un pago, con PDFKit
const PDFDocument = require('pdfkit');
const { fechaCorta } = require('../fechas');
const { montoEnLetras } = require('../numero-a-letras');
const {
  MARGEN, ANCHO, COLOR, GRIS, GRIS_CLARO,
  plata, conCeros, paraArchivo, dibujarEncabezado, dibujarPies,
} = require('../pdf/comun');

const MEDIOS = { efectivo: 'en efectivo', transferencia: 'por transferencia', mercado_pago: 'por Mercado Pago', otro: '' };

// "Recibo-0007-Marta-Gomez.pdf"
function nombreRecibo(pago) {
  return `Recibo-${conCeros(pago.numero_recibo, 4)}-${paraArchivo(pago.cliente_nombre)}.pdf`;
}

// pago: el pago con cliente y trabajo; cuenta: la cuenta del trabajo;
// pagadoHastaEste: lo pagado contando este pago y los anteriores (no los posteriores)
function generarRecibo(pago, cuenta, pagadoHastaEste, config, rutaLogo, salida) {
  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGEN,
    bufferPages: true,
    info: { Title: `Recibo N° ${conCeros(pago.numero_recibo, 4)}`, Author: config.nombre || 'Obra al día' },
  });
  doc.pipe(salida);

  dibujarEncabezado(doc, config, rutaLogo);

  // ---------- Título, número y fecha ----------
  const yTitulo = doc.y;
  doc.font('Helvetica-Bold').fontSize(20).fillColor(COLOR).text('RECIBO', MARGEN, yTitulo);
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#000')
    .text(`N° ${conCeros(pago.numero_recibo, 4)}`, MARGEN, yTitulo + 2, { width: ANCHO, align: 'right' });
  doc.font('Helvetica').fontSize(9).fillColor(GRIS)
    .text(`Fecha: ${fechaCorta(pago.fecha)}`, { width: ANCHO, align: 'right' });
  doc.y = yTitulo + 44;

  // ---------- El texto del recibo ----------
  const medio = MEDIOS[pago.medio];
  doc.font('Helvetica').fontSize(12).fillColor('#000');
  doc.text('Recibí de ', MARGEN, doc.y, { continued: true, width: ANCHO, lineGap: 4 })
    .font('Helvetica-Bold').text(pago.cliente_nombre, { continued: true })
    .font('Helvetica').text(' la suma de ', { continued: true })
    .font('Helvetica-Bold').text(plata(pago.monto), { continued: true })
    .font('Helvetica').text(` (${montoEnLetras(pago.monto)})${medio ? ` ${medio}` : ''}, en concepto de pago por el trabajo `, { continued: true })
    .font('Helvetica-Bold').text(`"${pago.titulo}"`, { continued: true })
    .font('Helvetica').text('.');

  if (pago.nota) {
    doc.moveDown(0.6);
    doc.font('Helvetica-Oblique').fontSize(10).fillColor(GRIS).text(pago.nota, MARGEN, doc.y, { width: ANCHO });
  }
  doc.y += 24;

  // ---------- Estado de la cuenta ----------
  const saldo = Math.round((cuenta.total - pagadoHastaEste) * 100) / 100;
  const filas = [
    ['Total del trabajo', plata(cuenta.total)],
    ['Pagado hasta este recibo (incluido)', plata(pagadoHastaEste)],
  ];
  const yCaja = doc.y;
  const altoCaja = filas.length * 20 + 44;
  doc.rect(MARGEN, yCaja, ANCHO, altoCaja).fill(GRIS_CLARO);
  let y = yCaja + 12;
  for (const [etiqueta, valor] of filas) {
    doc.font('Helvetica').fontSize(11).fillColor('#000')
      .text(etiqueta, MARGEN + 14, y, { width: ANCHO - 160 })
      .text(valor, MARGEN + ANCHO - 150, y, { width: 136, align: 'right' });
    y += 20;
  }
  doc.moveTo(MARGEN + 14, y).lineTo(MARGEN + ANCHO - 14, y).lineWidth(0.5).strokeColor('#b8c0cc').stroke();
  y += 8;
  const textoSaldo = saldo > 0 ? 'Saldo pendiente' : saldo < 0 ? 'Saldo a favor del cliente' : 'Trabajo pagado en su totalidad';
  doc.font('Helvetica-Bold').fontSize(13).fillColor(saldo > 0 ? '#000' : '#1d7f43')
    .text(textoSaldo, MARGEN + 14, y, { width: ANCHO - 160 })
    .text(saldo === 0 ? '' : plata(Math.abs(saldo)), MARGEN + ANCHO - 150, y, { width: 136, align: 'right' });
  doc.y = yCaja + altoCaja + 70;

  // ---------- Firma ----------
  const xFirma = MARGEN + ANCHO - 220;
  doc.moveTo(xFirma, doc.y).lineTo(MARGEN + ANCHO, doc.y).lineWidth(0.8).strokeColor('#000').stroke();
  doc.font('Helvetica').fontSize(9).fillColor(GRIS)
    .text(config.nombre ? `Firma · ${config.nombre}` : 'Firma', xFirma, doc.y + 6, { width: 220, align: 'center' });

  // ---------- Aclaración al pie ----------
  dibujarPies(doc, () => `Recibo N° ${conCeros(pago.numero_recibo, 4)} · Este recibo no reemplaza a la factura.`);
  doc.end();
}

module.exports = { generarRecibo, nombreRecibo };
