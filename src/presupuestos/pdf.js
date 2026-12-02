// Arma el PDF de un presupuesto con PDFKit.
const PDFDocument = require('pdfkit');
const { fechaCorta } = require('../fechas');
const { subtotalItem, aPesos, IVA } = require('./calculo');

const {
  MARGEN, ANCHO, COLOR, GRIS, GRIS_CLARO, BORDE,
  plata, numero, conCeros, paraArchivo, dibujarEncabezado, dibujarPies,
} = require('../pdf/comun');

// "Presupuesto-015-v2-Marta-Gomez.pdf" (sin tildes ni espacios, para que ande en cualquier celular)
function nombreArchivo(p) {
  return `Presupuesto-${conCeros(p.numero)}${p.version > 1 ? `-v${p.version}` : ''}-${paraArchivo(p.cliente_nombre)}.pdf`;
}

// Columnas de las tablas de renglones: [título, ancho, alineación]
const COLUMNAS = [
  ['Descripción', 235, 'left'],
  ['Cant.', 50, 'right'],
  ['Unidad', 55, 'left'],
  ['P. unitario', 80, 'right'],
  ['Subtotal', 75, 'right'],
];

function generarPDF(p, config, rutaLogo, salida) {
  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGEN,
    bufferPages: true, // para numerar las páginas al final
    info: { Title: `Presupuesto N° ${conCeros(p.numero)}`, Author: config.nombre || 'Obra al día' },
  });
  doc.pipe(salida);

  // Hasta dónde puede llegar el contenido; el número de página va 10 pt más abajo
  const limiteInferior = () => doc.page.height - MARGEN;
  // Si lo que sigue no entra en la hoja, pasa a una nueva
  const asegurarEspacio = (alto) => {
    if (doc.y + alto > limiteInferior()) {
      doc.addPage();
      return true;
    }
    return false;
  };

  // ---------- Encabezado: logo y datos del electricista ----------
  dibujarEncabezado(doc, config, rutaLogo);

  // ---------- Título, número y fechas ----------
  const yTitulo = doc.y;
  doc.font('Helvetica-Bold').fontSize(20).fillColor(COLOR).text('PRESUPUESTO', MARGEN, yTitulo);
  if (p.estado === 'borrador') {
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#b42318').text('BORRADOR · TODAVÍA NO ENVIADO', MARGEN, doc.y + 2);
  }
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#000')
    .text(`N° ${conCeros(p.numero)}${p.version > 1 ? ` (versión ${p.version})` : ''}`, MARGEN, yTitulo + 2, { width: ANCHO, align: 'right' });
  doc.font('Helvetica').fontSize(9).fillColor(GRIS)
    .text(`Fecha: ${fechaCorta(p.fecha)}`, { width: ANCHO, align: 'right' })
    .text(`Válido hasta: ${fechaCorta(p.vence_el)}`, { width: ANCHO, align: 'right' });
  doc.y += 12;

  // ---------- Cliente y trabajo ----------
  const yCaja = doc.y;
  const lineasCliente = [
    ['Cliente', p.cliente_nombre],
    p.cliente_telefono && ['Teléfono', p.cliente_telefono],
    p.direccion && ['Dirección', p.direccion],
    ['Trabajo', p.titulo],
  ].filter(Boolean);
  doc.fontSize(10);
  let altoCaja = 16;
  for (const [, valor] of lineasCliente) altoCaja += doc.heightOfString(valor, { width: ANCHO - 100 }) + 4;
  doc.rect(MARGEN, yCaja, ANCHO, altoCaja).fill(GRIS_CLARO);
  doc.y = yCaja + 8;
  for (const [etiqueta, valor] of lineasCliente) {
    const y = doc.y;
    doc.font('Helvetica-Bold').fillColor(GRIS).text(etiqueta, MARGEN + 10, y, { width: 80 });
    doc.font('Helvetica').fillColor('#000').text(valor, MARGEN + 90, y, { width: ANCHO - 100 });
    doc.y += 4;
  }
  doc.y = yCaja + altoCaja + 10;

  if (p.trabajo_descripcion) {
    doc.font('Helvetica').fontSize(10).fillColor('#000').text(p.trabajo_descripcion, MARGEN, doc.y, { width: ANCHO });
    doc.y += 10;
  }

  // ---------- Tablas de renglones ----------
  function encabezadoTabla() {
    const y = doc.y;
    doc.rect(MARGEN, y, ANCHO, 18).fill(COLOR);
    let x = MARGEN;
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#fff');
    for (const [titulo, ancho, alineacion] of COLUMNAS) {
      doc.text(titulo, x + 5, y + 5, { width: ancho - 10, align: alineacion });
      x += ancho;
    }
    doc.y = y + 18;
  }

  function tabla(titulo, items, totalTexto, total) {
    if (!items.length) return;
    asegurarEspacio(60); // que el título no quede solo al final de una hoja
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#000').text(titulo, MARGEN, doc.y + 6);
    doc.y += 4;
    encabezadoTabla();

    items.forEach((item, i) => {
      const celdas = [
        item.descripcion,
        numero(item.cantidad),
        item.unidad || '',
        item.precio_unitario === null ? 'a definir' : plata(item.precio_unitario),
        item.precio_unitario === null ? '—' : plata(aPesos(subtotalItem(item))),
      ];
      doc.font('Helvetica').fontSize(9);
      const alto = Math.max(...celdas.map((texto, c) => doc.heightOfString(texto, { width: COLUMNAS[c][1] - 10 }))) + 10;
      if (asegurarEspacio(alto)) encabezadoTabla(); // en una hoja nueva, se repite el encabezado
      doc.font('Helvetica').fontSize(9); // el encabezado deja la fuente en negrita

      const y = doc.y;
      if (i % 2 === 1) doc.rect(MARGEN, y, ANCHO, alto).fill(GRIS_CLARO); // renglones alternados
      let x = MARGEN;
      doc.fillColor('#000');
      celdas.forEach((texto, c) => {
        const [, ancho, alineacion] = COLUMNAS[c];
        doc.text(texto, x + 5, y + 5, { width: ancho - 10, align: alineacion });
        x += ancho;
      });
      doc.y = y + alto;
    });

    asegurarEspacio(22);
    const y = doc.y;
    doc.moveTo(MARGEN, y).lineTo(MARGEN + ANCHO, y).lineWidth(0.5).strokeColor(BORDE).stroke();
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#000')
      .text(totalTexto, MARGEN, y + 6, { width: ANCHO - 80, align: 'right' })
      .text(plata(total), MARGEN + ANCHO - 80, y + 6, { width: 75, align: 'right' });
    doc.y = y + 26;
  }

  const t = p.totales;
  tabla('Materiales', p.items.filter((i) => i.tipo === 'material'), 'Subtotal materiales', t.materiales);
  tabla('Mano de obra', p.items.filter((i) => i.tipo === 'mano_obra'), 'Subtotal mano de obra', t.mano_obra);

  // ---------- Totales ----------
  const renglonesTotal = [];
  if (t.descuento || t.iva) renglonesTotal.push(['Subtotal', plata(t.subtotal)]);
  if (t.descuento) {
    const detalle = p.descuento_tipo === 'porcentaje' ? ` (${numero(p.descuento_valor)} %)` : '';
    // Guion común: la fuente incluida (Helvetica) no tiene el signo menos tipográfico "−"
    renglonesTotal.push([`Descuento${detalle}`, `-${plata(t.descuento)}`]);
  }
  if (t.iva) renglonesTotal.push([`IVA ${IVA * 100} %`, plata(t.iva)]);

  asegurarEspacio(renglonesTotal.length * 16 + 50);
  const xTotales = MARGEN + ANCHO - 230;
  doc.y += 4;
  for (const [etiqueta, valor] of renglonesTotal) {
    const y = doc.y;
    doc.font('Helvetica').fontSize(10).fillColor('#000')
      .text(etiqueta, xTotales, y, { width: 140, align: 'right' })
      .text(valor, xTotales + 140, y, { width: 85, align: 'right' });
    doc.y = y + 16;
  }
  const yTotal = doc.y + 2;
  doc.rect(xTotales, yTotal, 230, 26).fill(COLOR);
  doc.font('Helvetica-Bold').fontSize(13).fillColor('#fff')
    .text('TOTAL', xTotales + 10, yTotal + 7, { width: 120 })
    .text(plata(t.total), xTotales + 100, yTotal + 7, { width: 120, align: 'right' });
  doc.y = yTotal + 34;

  // ---------- Condiciones ----------
  const condiciones = [
    ['Validez', `Este presupuesto es válido por ${p.validez_dias} día${p.validez_dias > 1 ? 's' : ''} (hasta el ${fechaCorta(p.vence_el)}).`],
    p.forma_pago && ['Forma de pago', p.forma_pago],
    p.notas && ['Notas', p.notas],
  ].filter(Boolean);
  for (const [etiqueta, texto] of condiciones) {
    doc.font('Helvetica').fontSize(9);
    asegurarEspacio(doc.heightOfString(texto, { width: ANCHO }) + 18);
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#000').text(etiqueta, MARGEN, doc.y);
    doc.font('Helvetica').fillColor(GRIS).text(texto, MARGEN, doc.y + 1, { width: ANCHO });
    doc.y += 6;
  }

  // ---------- Pie de página en todas las hojas ----------
  dibujarPies(doc, (hoja, total) => `Presupuesto N° ${conCeros(p.numero)}${p.version > 1 ? ` v${p.version}` : ''} · Página ${hoja} de ${total}`);

  doc.end();
}

module.exports = { generarPDF, nombreArchivo };
