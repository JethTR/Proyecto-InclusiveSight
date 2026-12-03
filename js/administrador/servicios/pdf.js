// PDF sencillo para exportar los reportes (HU-0048), sin bibliotecas externas: tamaño A4, fuente Helvetica,
// títulos, párrafos, tablas y barras. Los textos se escriben en la codificación WinAnsi, que incluye las tildes,
// la ñ, «», · y …; lo que no existe en ella (por ejemplo →) se reemplaza.

const ANCHO = 595;
const ALTO = 842;
const MARGEN = 48;
const UTIL = ANCHO - 2 * MARGEN;
const AZUL = '0.071 0.188 0.478'; // #12307a, el color de la app
const AMARILLO = '1 0.784 0.239';   // #ffc83d

const EXTRA_WINANSI = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a,
  '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97,
  '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
};

/** Texto en WinAnsi (un carácter por byte), listo para ir entre paréntesis en el PDF. */
function codificar(texto) {
  let salida = '';
  for (const c of String(texto).replace(/→/g, '->').replace(/≥/g, '>=')) {
    const n = c.codePointAt(0);
    if (n < 128 || (n >= 160 && n <= 255)) salida += String.fromCharCode(n);
    else if (EXTRA_WINANSI[c]) salida += String.fromCharCode(EXTRA_WINANSI[c]);
    else salida += '?';
  }
  return salida.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/** Ancho aproximado de un texto en Helvetica (la media de sus letras ronda la mitad del tamaño). */
const anchoTexto = (texto, tamano, negrita) => String(texto).length * tamano * (negrita ? 0.56 : 0.52);

function recortar(texto, ancho, tamano, negrita) {
  let t = String(texto);
  if (anchoTexto(t, tamano, negrita) <= ancho) return t;
  while (t.length > 1 && anchoTexto(`${t}…`, tamano, negrita) > ancho) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

export class DocumentoPdf {
  constructor() {
    this.paginas = [];
    this.nuevaPagina();
  }

  nuevaPagina() {
    this.ops = [];
    this.paginas.push(this.ops);
    this.y = ALTO - MARGEN;
  }

  /** Pasa a otra página si no queda alto suficiente. */
  reservar(alto) {
    if (this.y - alto < MARGEN) this.nuevaPagina();
  }

  escribir(texto, x, y, { tamano = 10, negrita = false, color = '0 0 0' } = {}) {
    this.ops.push(`BT ${color} rg /${negrita ? 'F2' : 'F1'} ${tamano} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${codificar(texto)}) Tj ET`);
  }

  rectangulo(x, y, ancho, alto, color) {
    this.ops.push(`${color} rg ${x.toFixed(1)} ${y.toFixed(1)} ${ancho.toFixed(1)} ${alto.toFixed(1)} re f`);
  }

  linea() {
    this.ops.push(`0.8 G 0.5 w ${MARGEN} ${(this.y - 4).toFixed(1)} m ${ANCHO - MARGEN} ${(this.y - 4).toFixed(1)} l S`);
    this.y -= 10;
  }

  espacio(alto = 8) {
    this.y -= alto;
  }

  /** Párrafo con saltos de línea automáticos. */
  parrafo(texto, { tamano = 10, negrita = false, color, x = MARGEN } = {}) {
    const palabras = String(texto).split(/\s+/);
    let linea = '';
    const lineas = [];
    for (const palabra of palabras) {
      const prueba = linea ? `${linea} ${palabra}` : palabra;
      if (anchoTexto(prueba, tamano, negrita) > UTIL - (x - MARGEN) && linea) {
        lineas.push(linea);
        linea = palabra;
      } else {
        linea = prueba;
      }
    }
    if (linea) lineas.push(linea);
    for (const l of lineas) {
      this.reservar(tamano * 1.45);
      this.y -= tamano * 1.45;
      this.escribir(l, x, this.y, { tamano, negrita, color });
    }
  }

  titulo(texto) {
    this.reservar(40);
    this.espacio(6);
    this.parrafo(texto, { tamano: 14, negrita: true, color: AZUL });
    this.espacio(4);
  }

  /**
   * Tabla. columnas: [{ titulo, ancho (fracción del ancho útil), alinear: 'derecha'? }].
   * Una celda puede ser texto o { barra: 0..1 } (barra horizontal, como en los reportes del panel).
   */
  tabla(columnas, filas) {
    const tamano = 9;
    const alto = 16;
    const xs = [];
    let x = MARGEN;
    for (const c of columnas) {
      xs.push(x);
      x += c.ancho * UTIL;
    }
    const cabecera = () => {
      this.reservar(alto * 2);
      this.y -= alto;
      this.rectangulo(MARGEN, this.y - 4, UTIL, alto, '0.906 0.922 0.957');
      columnas.forEach((c, i) => {
        const ancho = c.ancho * UTIL - 6;
        const t = recortar(c.titulo, ancho, tamano, true);
        const tx = c.alinear === 'derecha' ? xs[i] + ancho - anchoTexto(t, tamano, true) : xs[i] + 3;
        this.escribir(t, tx, this.y, { tamano, negrita: true, color: AZUL });
      });
    };
    cabecera();
    for (const fila of filas) {
      if (this.y - alto < MARGEN) {
        this.nuevaPagina();
        cabecera();
      }
      this.y -= alto;
      fila.forEach((celda, i) => {
        const ancho = columnas[i].ancho * UTIL - 6;
        if (celda && typeof celda === 'object' && 'barra' in celda) {
          this.rectangulo(xs[i] + 3, this.y - 1, ancho, 8, '0.906 0.922 0.957');
          this.rectangulo(xs[i] + 3, this.y - 1, Math.max(1, ancho * Math.min(1, celda.barra)), 8, celda.color === 'acento' ? AMARILLO : AZUL);
          return;
        }
        const t = recortar(celda ?? '', ancho, tamano, false);
        const tx = columnas[i].alinear === 'derecha' ? xs[i] + ancho - anchoTexto(t, tamano, false) : xs[i] + 3;
        this.escribir(t, tx, this.y, { tamano });
      });
      this.ops.push(`0.85 G 0.3 w ${MARGEN} ${(this.y - 5).toFixed(1)} m ${ANCHO - MARGEN} ${(this.y - 5).toFixed(1)} l S`);
    }
    this.espacio(6);
  }

  /** Archivo PDF (Blob). pie: texto al final de cada página (se agrega «Página n de N»). */
  generar(pie = '') {
    const total = this.paginas.length;
    const objetos = [];
    const agregar = (contenido) => {
      objetos.push(contenido);
      return objetos.length;
    };
    const catalogo = agregar(null);
    const paginas = agregar(null);
    const fuente = agregar('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const negrita = agregar('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const hijos = this.paginas.map((ops, i) => {
      const texto = `${pie}${pie ? ' · ' : ''}Página ${i + 1} de ${total}`;
      const contenido = [...ops, `BT 0.4 0.4 0.4 rg /F1 8 Tf ${MARGEN} 28 Td (${codificar(texto)}) Tj ET`].join('\n');
      const flujo = agregar(`<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`);
      return agregar(`<< /Type /Page /Parent ${paginas} 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] `
        + `/Resources << /Font << /F1 ${fuente} 0 R /F2 ${negrita} 0 R >> >> /Contents ${flujo} 0 R >>`);
    });
    objetos[catalogo - 1] = `<< /Type /Catalog /Pages ${paginas} 0 R >>`;
    objetos[paginas - 1] = `<< /Type /Pages /Kids [${hijos.map((h) => `${h} 0 R`).join(' ')}] /Count ${hijos.length} >>`;

    let salida = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
    const posiciones = [];
    objetos.forEach((o, i) => {
      posiciones.push(salida.length);
      salida += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const xref = salida.length;
    salida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
    salida += posiciones.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('');
    salida += `trailer\n<< /Size ${objetos.length + 1} /Root ${catalogo} 0 R >>\nstartxref\n${xref}\n%%EOF`;
    // Un carácter = un byte (todo el texto ya está en WinAnsi)
    const bytes = new Uint8Array(salida.length);
    for (let i = 0; i < salida.length; i += 1) bytes[i] = salida.charCodeAt(i) & 0xff;
    return new Blob([bytes], { type: 'application/pdf' });
  }
}
