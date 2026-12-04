// 10.1 a 10.4 · Reportes del panel (HU-0045 a HU-0048).
//   #reportes            10.1 Uso: rutas completadas, estudiantes activos, ayudas, tiempo medio, rutas por día y modo
//   #reportes/mas-usados 10.2 Top 10 de destinos y rutas, con recorridos y tasa de llegada
//   #reportes/zonas      10.3 Zonas con más desvíos, ayudas y pérdidas de señal; candidatas para nuevos puntos
//   Exportar             10.4 PDF o CSV con el periodo, los filtros, la fecha de generación y la institución
//
// Las cifras salen del registro anónimo de uso de la app (js/compartido/servicios/uso.js) del campus elegido en el
// panel y, si está marcada la casilla, de datos de ejemplo (js/administrador/servicios/datos-ejemplo.js).

import { cargarCampus } from '../../../compartido/servicios/campus.js';
import { leerEventos } from '../../../compartido/servicios/uso.js';
import { elementos, buscarElemento } from '../../../compartido/mapa/geojson.js';
import { dibujarMapa } from '../../../compartido/mapa/dibujar.js';
import { clonar, llenar } from '../../../compartido/componentes/plantillas.js';
import { anunciar } from '../../../compartido/servicios/anuncios.js';
import { eventosDeEjemplo } from '../../servicios/datos-ejemplo.js';
import { DocumentoPdf } from '../../servicios/pdf.js';

const INSTITUCION = 'Universidad · Oficina de Inclusión';
const PERIODOS = { 7: 'Últimos 7 días', 30: 'Últimos 30 días', 182: 'Semestre (últimos 182 días)' };
const MODOS = { 'voz-vibracion': 'Voz y vibración', voz: 'Solo voz', vibracion: 'Solo vibración' };
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const ESTADOS_ZONA = {
  revisar: { texto: 'Revisar', icono: 'warning' },
  'sin-cobertura': { texto: 'Sin cobertura', icono: 'signal_disconnected' },
  normal: { texto: 'Normal', icono: 'check_circle' },
};
const TOP = 10;

let campus = null;
const estado = { periodo: 7, edificio: '', ejemplo: true, pestana: 'uso' };

const $ = (selector, raiz = document) => raiz.querySelector(selector);
const seccion = () => $('#vista-reportes');
const numero = (n) => Math.round(n).toLocaleString('es-PE');
const porcentaje = (x) => `${Math.round(x * 100)} %`;
const fechaCorta = (d) => d.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit' });

/* ===== Cálculo ===== */

function rango(dias, hasta = new Date()) {
  const desde = new Date(hasta);
  desde.setHours(0, 0, 0, 0);
  desde.setDate(desde.getDate() - (dias - 1));
  return { desde, hasta };
}

function eventos() {
  const reales = leerEventos(campus.sede.id);
  return estado.ejemplo ? [...eventosDeEjemplo(campus), ...reales] : reales;
}

const destino = (id) => buscarElemento(campus.mapa, 'destino', id);
const nombreDestino = (id) => destino(id)?.properties.nombre ?? id;
const nombreEdificio = (id) => buscarElemento(campus.mapa, 'edificio', id)?.properties.nombre ?? 'Exteriores';
const referenciaPunto = (id) => buscarElemento(campus.mapa, 'punto', id)?.properties.referencia ?? 'Otra ubicación';

/** Rutas por día (7 días), por semana (30 días) o por mes (semestre). */
function serie(iniciadas, completadas, dias, desde) {
  const grupos = [];
  const clave = (fecha) => {
    if (dias <= 7) return fecha.toDateString();
    if (dias <= 30) return String(Math.floor((fecha - desde) / (7 * 86400000)));
    return `${fecha.getFullYear()}-${fecha.getMonth()}`;
  };
  for (let d = 0; d < dias; d += 1) {
    const fecha = new Date(desde);
    fecha.setDate(fecha.getDate() + d);
    const k = clave(fecha);
    if (grupos.at(-1)?.k === k) continue;
    const etiqueta = dias <= 7 ? DIAS[fecha.getDay()]
      : dias <= 30 ? `Sem. ${fechaCorta(fecha)}`
        : fecha.toLocaleDateString('es-PE', { month: 'short' }).replace('.', '');
    const detalle = dias <= 7 ? `${DIAS[fecha.getDay()]} ${fechaCorta(fecha)}`
      : dias <= 30 ? `Semana del ${fechaCorta(fecha)}`
        : fecha.toLocaleDateString('es-PE', { month: 'long', year: 'numeric' });
    grupos.push({ k, etiqueta, detalle, iniciadas: 0, completadas: 0 });
  }
  const sumar = (lista, campo) => {
    for (const e of lista) {
      const g = grupos.find((x) => x.k === clave(new Date(e.t)));
      if (g) g[campo] += 1;
    }
  };
  sumar(iniciadas, 'iniciadas');
  sumar(completadas, 'completadas');
  return grupos;
}

/** Los tres reportes de un periodo (en días), con el edificio elegido. */
function calcular(dias) {
  const { desde, hasta } = rango(dias);
  const antes = { desde: new Date(desde.getTime() - dias * 86400000), hasta: desde };
  const todos = eventos();
  const edificioDe = (e) => (e.destino ? destino(e.destino)?.properties.edificio ?? null : e.zona?.edificioId ?? null);
  const delEdificio = (e) => !estado.edificio || edificioDe(e) === estado.edificio;
  const en = ({ desde: d, hasta: h }) => (e) => {
    const t = new Date(e.t);
    return t >= d && t <= h;
  };
  const periodo = todos.filter(en({ desde, hasta })).filter(delEdificio);
  const deTipo = (lista, tipo) => lista.filter((e) => e.tipo === tipo);
  const iniciadas = deTipo(periodo, 'ruta-iniciada');
  const completadas = deTipo(periodo, 'ruta-completada');
  const ayudas = deTipo(periodo, 'ayuda');
  const ayudasAntes = deTipo(todos.filter(en(antes)).filter(delEdificio), 'ayuda').length;

  // 10.1 · Uso
  const uso = {
    iniciadas: iniciadas.length,
    completadas: completadas.length,
    estudiantes: new Set(iniciadas.map((e) => e.u)).size,
    ayudas: ayudas.length,
    ayudasAntes,
    sinAyuda: completadas.length ? completadas.filter((e) => !e.ayuda).length / completadas.length : 0,
    minutos: completadas.length ? completadas.reduce((s, e) => s + (e.segundos ?? 0), 0) / completadas.length / 60 : 0,
    serie: serie(iniciadas, completadas, dias, desde),
    modos: Object.entries(MODOS).map(([id, nombre]) => ({ nombre, valor: iniciadas.filter((e) => e.modo === id).length })),
  };

  // 10.2 · Más usados
  const ranking = (claveDe, nombreDe) => {
    const mapa = new Map();
    for (const e of iniciadas) {
      const k = claveDe(e);
      if (!mapa.has(k)) mapa.set(k, { nombre: nombreDe(e), edificio: nombreEdificio(destino(e.destino)?.properties.edificio), iniciadas: 0, completadas: 0 });
      mapa.get(k).iniciadas += 1;
    }
    for (const e of completadas) mapa.get(claveDe(e)) && (mapa.get(claveDe(e)).completadas += 1);
    return [...mapa.values()]
      .sort((a, b) => b.iniciadas - a.iniciadas || a.nombre.localeCompare(b.nombre))
      .slice(0, TOP)
      .map((f) => ({ ...f, tasa: f.iniciadas ? Math.min(1, f.completadas / f.iniciadas) : 0 }));
  };
  const masUsados = {
    destinos: ranking((e) => e.destino, (e) => nombreDestino(e.destino)),
    rutas: ranking((e) => `${e.origen}|${e.destino}`, (e) => `${referenciaPunto(e.origen)} → ${nombreDestino(e.destino)}`),
  };

  // 10.3 · Zonas
  const porZona = new Map();
  for (const e of periodo) {
    if (!e.zona || !['desvio', 'ayuda', 'sin-senal'].includes(e.tipo)) continue;
    if (!porZona.has(e.zona.id)) porZona.set(e.zona.id, { zona: e.zona, desvios: 0, ayudas: 0, sinSenal: 0 });
    const z = porZona.get(e.zona.id);
    if (e.tipo === 'desvio') z.desvios += 1;
    if (e.tipo === 'ayuda') z.ayudas += 1;
    if (e.tipo === 'sin-senal') z.sinSenal += 1;
  }
  const zonas = [...porZona.values()].sort((a, b) => (b.desvios + b.ayudas + b.sinSenal) - (a.desvios + a.ayudas + a.sinSenal));
  const mayor = Math.max(0, ...zonas.map((z) => z.desvios + z.ayudas));
  for (const z of zonas) {
    if (z.sinSenal >= 3 && z.sinSenal >= z.desvios) z.estado = 'sin-cobertura';
    else if (z.desvios + z.ayudas >= Math.max(5, mayor * 0.5)) z.estado = 'revisar';
    else z.estado = 'normal';
  }

  return { dias, desde, hasta, uso, masUsados, zonas, candidatas: candidatas(zonas), vacio: !iniciadas.length && !zonas.length };
}

/** CA175 y CA177: pisos con destinos y sin puntos activos, más las zonas sin cobertura del periodo. */
function candidatas(zonas) {
  const lista = [];
  const pisos = new Map();
  for (const d of elementos(campus.mapa, 'destino')) {
    const { edificio, piso } = d.properties;
    if (estado.edificio && edificio !== estado.edificio) continue;
    const k = `${edificio}|${piso}`;
    pisos.set(k, (pisos.get(k) ?? 0) + 1);
  }
  const activos = new Set(elementos(campus.mapa, 'punto')
    .filter((p) => p.properties.activo !== false)
    .map((p) => `${p.properties.edificio}|${p.properties.piso}`));
  for (const [k, cantidad] of pisos) {
    if (activos.has(k)) continue;
    const [edificio, piso] = k.split('|');
    lista.push(`${nombreEdificio(edificio === 'null' ? null : edificio)} · piso ${piso}: ${cantidad} destino${cantidad > 1 ? 's' : ''} sin ningún punto de referencia activo`);
  }
  for (const z of zonas.filter((x) => x.estado === 'sin-cobertura')) {
    lista.push(`${z.zona.nombre} (${z.zona.edificio} · piso ${z.zona.piso}): ${z.sinSenal} veces sin señal en el periodo`);
  }
  return lista;
}

/* ===== Pintar ===== */

function filaBarra(nombre, fraccion, valor, tasa = '') {
  const fila = clonar('fila-barra', { nombre, valor, tasa });
  fila.querySelector('.barra-relleno').style.width = `${Math.round(Math.min(1, fraccion) * 100)}%`;
  if (!tasa) fila.querySelector('tr').lastElementChild.remove();
  return fila;
}

function pintarUso(r) {
  const { uso } = r;
  const cambio = uso.ayudas - uso.ayudasAntes;
  llenar(seccion(), {
    completadas: numero(uso.completadas),
    'completadas-detalle': `de ${numero(uso.iniciadas)} iniciadas · ${porcentaje(uso.sinAyuda)} llegó sin pedir ayuda`,
    estudiantes: numero(uso.estudiantes),
    ayudas: numero(uso.ayudas),
    'ayudas-detalle': cambio > 0 ? `Atención: ${cambio} más que el periodo anterior`
      : cambio < 0 ? `${-cambio} menos que el periodo anterior` : 'Igual que el periodo anterior',
    tiempo: uso.completadas ? `${uso.minutos.toFixed(1).replace('.0', '')} min` : '—',
    'titulo-grafico': r.dias <= 7 ? 'Rutas por día' : r.dias <= 30 ? 'Rutas por semana' : 'Rutas por mes',
    'columna-periodo': r.dias <= 7 ? 'Día' : r.dias <= 30 ? 'Semana' : 'Mes',
  });
  $('[data-indicador="ayudas"]', seccion()).classList.toggle('indicador-alerta', cambio > 0);

  const maximo = Math.max(1, ...uso.serie.map((g) => g.iniciadas));
  $('[data-lista="grafico-rutas"]').replaceChildren(...uso.serie.map((g) => {
    const columna = document.createElement('div');
    columna.className = 'columna-grafico';
    const valor = document.createElement('span');
    valor.textContent = numero(g.iniciadas);
    const barra = document.createElement('span');
    barra.className = 'barra-vertical';
    barra.style.height = `${Math.round((g.iniciadas / maximo) * 100)}%`;
    const etiqueta = document.createElement('span');
    etiqueta.className = 'etiqueta';
    etiqueta.textContent = g.etiqueta;
    columna.append(valor, barra, etiqueta);
    return columna;
  }));
  $('[data-lista="tabla-rutas"]').replaceChildren(...uso.serie.map((g) => {
    const tr = document.createElement('tr');
    for (const texto of [g.detalle, numero(g.iniciadas), numero(g.completadas)]) {
      const td = document.createElement('td');
      td.textContent = texto;
      tr.append(td);
    }
    return tr;
  }));
  const totalModos = Math.max(1, uso.modos.reduce((s, m) => s + m.valor, 0));
  $('[data-lista="modos"]').replaceChildren(...uso.modos.map((m) => filaBarra(m.nombre, m.valor / totalModos, `${porcentaje(m.valor / totalModos)} (${numero(m.valor)})`)));
}

function pintarMasUsados(r) {
  for (const [lista, filas] of [['destinos-usados', r.masUsados.destinos], ['rutas-usadas', r.masUsados.rutas]]) {
    const maximo = Math.max(1, ...filas.map((f) => f.iniciadas));
    const contenido = filas.map((f) => filaBarra(f.nombre, f.iniciadas / maximo, numero(f.iniciadas), porcentaje(f.tasa)));
    if (!contenido.length) {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td colspan="4">Sin recorridos en este periodo.</td>';
      contenido.push(tr);
    }
    $(`[data-lista="${lista}"]`).replaceChildren(...contenido);
  }
}

function pintarZonas(r) {
  const filas = r.zonas.slice(0, 15).map((z) => {
    const tr = document.createElement('tr');
    tr.setAttribute('role', 'row');
    // data-etiqueta: nombre de la columna que se ve junto a la cifra cuando la fila se apila (celular)
    const celdas = [[`${z.zona.nombre} · ${z.zona.edificio}, piso ${z.zona.piso}`, ''], [z.desvios, 'Desvíos'], [z.ayudas, 'Ayudas'], [z.sinSenal, 'Sin señal']];
    for (const [texto, etiqueta] of celdas) {
      const td = document.createElement('td');
      td.setAttribute('role', 'cell');
      if (etiqueta) td.dataset.etiqueta = etiqueta;
      td.textContent = String(texto);
      tr.append(td);
    }
    const td = document.createElement('td');
    td.setAttribute('role', 'cell');
    const info = ESTADOS_ZONA[z.estado];
    td.innerHTML = `<span class="estado" data-estado="${z.estado}"><span class="icono material-symbols-rounded" aria-hidden="true">${info.icono}</span> ${info.texto}</span>`;
    tr.append(td);
    return tr;
  });
  if (!filas.length) {
    const tr = document.createElement('tr');
    tr.innerHTML = '<td colspan="5">Sin desvíos, ayudas ni pérdidas de señal en este periodo.</td>';
    filas.push(tr);
  }
  $('[data-lista="zonas"]').replaceChildren(...filas);
  $('[data-lista="candidatas"]').replaceChildren(...(r.candidatas.length ? r.candidatas : ['Ninguna: todos los pisos con destinos tienen puntos activos.']).map((texto) => {
    const li = document.createElement('li');
    li.textContent = texto;
    return li;
  }));

  // Mapa: el edificio de la zona con más incidencias, con sus puntos de referencia
  const primera = r.zonas[0];
  const lienzo = $('#vista-reportes .mapa-lienzo');
  if (!seccion().querySelector('[data-reporte="zonas"]').hidden) {
    dibujarMapa(lienzo, campus.mapa, {
      piso: primera?.zona.piso ?? 1,
      pisos: [...new Set(r.zonas.map((z) => z.zona.piso))],
      destacar: primera?.zona.edificioId ?? undefined,
      puntos: true,
    });
  }
  llenar(seccion(), {
    'incidencias-descripcion': primera
      ? `Más incidencias: ${primera.zona.nombre} (${primera.zona.edificio}, piso ${primera.zona.piso}): ${primera.desvios} desvíos, ${primera.ayudas} ayudas y ${primera.sinSenal} veces sin señal.`
      : 'Sin incidencias en este periodo.',
  });
}

function pintar({ anunciarCambio = false } = {}) {
  const r = calcular(estado.periodo);
  for (const parte of seccion().querySelectorAll('[data-reporte]')) parte.hidden = parte.dataset.reporte !== estado.pestana || r.vacio;
  $('[data-mensaje="sin-datos"]', seccion()).hidden = !r.vacio;
  for (const p of seccion().querySelectorAll('[data-pestana]')) {
    if (p.dataset.pestana === estado.pestana) p.setAttribute('aria-current', 'page');
    else p.removeAttribute('aria-current');
  }
  for (const chip of seccion().querySelectorAll('[data-periodo]')) chip.setAttribute('aria-pressed', String(Number(chip.dataset.periodo) === estado.periodo));

  const reales = leerEventos(campus.sede.id).length;
  llenar(seccion(), {
    'origen-datos': `${campus.sede.nombre} · ${PERIODOS[estado.periodo]} (${r.desde.toLocaleDateString('es-PE')} al ${r.hasta.toLocaleDateString('es-PE')}). `
      + `${numero(reales)} evento${reales === 1 ? '' : 's'} registrado${reales === 1 ? '' : 's'} por la app en este navegador`
      + `${estado.ejemplo ? ' + datos de ejemplo.' : '.'} Datos agregados y anónimos.`,
  });
  if (!r.vacio) {
    pintarUso(r);
    pintarMasUsados(r);
    pintarZonas(r);
  }
  if (anunciarCambio) {
    llenar(seccion(), {
      'reporte-anuncio': r.vacio ? 'No hay datos en este periodo.'
        : `${PERIODOS[estado.periodo]}: ${numero(r.uso.completadas)} rutas completadas, ${numero(r.uso.estudiantes)} estudiantes activos.`,
    });
  }
}

function llenarEdificios() {
  const selector = $('#reporte-edificio');
  const opciones = [new Option('Todos los edificios', '')];
  for (const e of elementos(campus.mapa, 'edificio')) opciones.push(new Option(e.properties.nombre, e.properties.id));
  selector.replaceChildren(...opciones);
  if (![...selector.options].some((o) => o.value === estado.edificio)) estado.edificio = '';
  selector.value = estado.edificio;
}

/* ===== 10.4 · Exportar ===== */

function descargar(blob, nombre) {
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(blob);
  enlace.download = nombre;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

/** Datos comunes del encabezado (CA180) y de los filtros aplicados (CA179). */
function encabezado(r) {
  return [
    ['Institución', INSTITUCION],
    ['Campus', campus.sede.nombre],
    ['Periodo', `${PERIODOS[r.dias]}: ${r.desde.toLocaleDateString('es-PE')} al ${r.hasta.toLocaleDateString('es-PE')}`],
    ['Edificio', estado.edificio ? nombreEdificio(estado.edificio) : 'Todos'],
    ['Fuente', estado.ejemplo ? 'Registro anónimo de la app y datos de ejemplo' : 'Registro anónimo de la app'],
    ['Generado', new Date().toLocaleString('es-PE')],
  ];
}

function exportarCsv(r) {
  const filas = [['Reporte de uso de InclusiveSight'], ...encabezado(r), []];
  const { uso, masUsados, zonas } = r;
  filas.push(['Uso'], ['Indicador', 'Valor'],
    ['Rutas iniciadas', uso.iniciadas], ['Rutas completadas', uso.completadas],
    ['Llegadas sin pedir ayuda', porcentaje(uso.sinAyuda)], ['Estudiantes activos', uso.estudiantes],
    ['Ayudas pedidas', uso.ayudas], ['Ayudas del periodo anterior', uso.ayudasAntes],
    ['Tiempo medio por ruta (min)', uso.minutos.toFixed(1)], []);
  filas.push([r.dias <= 7 ? 'Día' : r.dias <= 30 ? 'Semana' : 'Mes', 'Rutas iniciadas', 'Rutas completadas'],
    ...uso.serie.map((g) => [g.detalle, g.iniciadas, g.completadas]), []);
  filas.push(['Modo de guía', 'Rutas'], ...uso.modos.map((m) => [m.nombre, m.valor]), []);
  filas.push(['Destinos más usados'], ['Destino', 'Edificio', 'Recorridos', 'Completadas', 'Tasa de llegada'],
    ...masUsados.destinos.map((f) => [f.nombre, f.edificio, f.iniciadas, f.completadas, porcentaje(f.tasa)]), []);
  filas.push(['Rutas más recorridas'], ['Ruta', 'Recorridos', 'Completadas', 'Tasa de llegada'],
    ...masUsados.rutas.map((f) => [f.nombre, f.iniciadas, f.completadas, porcentaje(f.tasa)]), []);
  filas.push(['Zonas'], ['Zona', 'Edificio', 'Piso', 'Desvíos', 'Ayudas', 'Sin señal', 'Estado'],
    ...zonas.map((z) => [z.zona.nombre, z.zona.edificio, z.zona.piso, z.desvios, z.ayudas, z.sinSenal, ESTADOS_ZONA[z.estado].texto]), []);
  filas.push(['Candidatas para nuevos puntos'], ...r.candidatas.map((c) => [c]));
  // Punto y coma: es el separador que espera Excel en español. BOM para que respete las tildes
  const celda = (v) => {
    const t = String(v ?? '');
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const texto = filas.map((f) => f.map(celda).join(';')).join('\r\n');
  return new Blob(['﻿', texto], { type: 'text/csv;charset=utf-8' });
}

function exportarPdf(r) {
  const pdf = new DocumentoPdf();
  const { uso, masUsados, zonas } = r;
  pdf.parrafo('InclusiveSight · Reporte de uso', { tamano: 20, negrita: true, color: '0.071 0.188 0.478' });
  pdf.espacio(4);
  for (const [clave, valor] of encabezado(r)) pdf.parrafo(`${clave}: ${valor}`, { tamano: 10 });
  pdf.parrafo('Datos agregados y anónimos: no identifican a ningún estudiante.', { tamano: 9 });
  pdf.linea();

  pdf.titulo('1. Uso del sistema');
  pdf.tabla([{ titulo: 'Indicador', ancho: 0.6 }, { titulo: 'Valor', ancho: 0.4, alinear: 'derecha' }], [
    ['Rutas iniciadas', numero(uso.iniciadas)],
    ['Rutas completadas', numero(uso.completadas)],
    ['Llegadas sin pedir ayuda', porcentaje(uso.sinAyuda)],
    ['Estudiantes activos (anónimos)', numero(uso.estudiantes)],
    ['Ayudas pedidas (periodo anterior)', `${numero(uso.ayudas)} (${numero(uso.ayudasAntes)})`],
    ['Tiempo medio por ruta', `${uso.minutos.toFixed(1)} min`],
  ]);
  const maxSerie = Math.max(1, ...uso.serie.map((g) => g.iniciadas));
  pdf.tabla([
    { titulo: r.dias <= 7 ? 'Día' : r.dias <= 30 ? 'Semana' : 'Mes', ancho: 0.3 },
    { titulo: '', ancho: 0.4 },
    { titulo: 'Iniciadas', ancho: 0.15, alinear: 'derecha' },
    { titulo: 'Completadas', ancho: 0.15, alinear: 'derecha' },
  ], uso.serie.map((g) => [g.detalle, { barra: g.iniciadas / maxSerie }, numero(g.iniciadas), numero(g.completadas)]));
  const totalModos = Math.max(1, uso.modos.reduce((s, m) => s + m.valor, 0));
  pdf.tabla([{ titulo: 'Modo de guía', ancho: 0.3 }, { titulo: '', ancho: 0.45 }, { titulo: 'Rutas', ancho: 0.25, alinear: 'derecha' }],
    uso.modos.map((m) => [m.nombre, { barra: m.valor / totalModos, color: 'acento' }, `${porcentaje(m.valor / totalModos)} (${numero(m.valor)})`]));

  pdf.titulo('2. Destinos y rutas más usados (top 10)');
  const ranking = (titulo, filas) => {
    const maximo = Math.max(1, ...filas.map((f) => f.iniciadas));
    pdf.tabla([
      { titulo, ancho: 0.45 }, { titulo: '', ancho: 0.25 },
      { titulo: 'Recorridos', ancho: 0.15, alinear: 'derecha' }, { titulo: 'Llegada', ancho: 0.15, alinear: 'derecha' },
    ], filas.length ? filas.map((f) => [f.nombre, { barra: f.iniciadas / maximo }, numero(f.iniciadas), porcentaje(f.tasa)])
      : [['Sin recorridos en este periodo.', '', '', '']]);
  };
  ranking('Destino', masUsados.destinos);
  ranking('Ruta', masUsados.rutas);

  pdf.titulo('3. Zonas problemáticas y sin cobertura');
  pdf.tabla([
    { titulo: 'Zona', ancho: 0.42 }, { titulo: 'Desvíos', ancho: 0.13, alinear: 'derecha' },
    { titulo: 'Ayudas', ancho: 0.13, alinear: 'derecha' }, { titulo: 'Sin señal', ancho: 0.14, alinear: 'derecha' },
    { titulo: 'Estado', ancho: 0.18 },
  ], zonas.length ? zonas.map((z) => [`${z.zona.nombre} · ${z.zona.edificio}, piso ${z.zona.piso}`, String(z.desvios), String(z.ayudas), String(z.sinSenal), ESTADOS_ZONA[z.estado].texto])
    : [['Sin incidencias en este periodo.', '', '', '', '']]);
  pdf.parrafo('Candidatas para nuevos puntos de referencia:', { tamano: 10, negrita: true });
  for (const c of r.candidatas.length ? r.candidatas : ['Ninguna.']) pdf.parrafo(`• ${c}`, { tamano: 9, x: 58 });
  return pdf.generar(`InclusiveSight · ${INSTITUCION} · ${campus.sede.nombre}`);
}

function abrirExportar(boton) {
  const dialogo = $('#dialogo-exportar');
  $('#exportar-periodo').value = String(estado.periodo);
  $('[data-mensaje="exportar-sin-datos"]', dialogo).hidden = true;
  dialogo.showModal();
  dialogo.addEventListener('close', () => boton.focus(), { once: true });
}

function enviarExportar(evento) {
  const dialogo = $('#dialogo-exportar');
  if (evento.submitter?.value !== 'descargar') return; // «Cancelar» cierra el diálogo
  const formulario = evento.currentTarget;
  const dias = Number(formulario.elements.periodo.value);
  const formato = formulario.elements.formato.value;
  const r = calcular(dias);
  if (r.vacio) {
    // CA181: sin datos no se genera un archivo vacío; el diálogo sigue abierto con el aviso
    evento.preventDefault();
    $('[data-mensaje="exportar-sin-datos"]', dialogo).hidden = false;
    return;
  }
  const nombre = `reporte-inclusivesight-${campus.sede.id}-${dias}-dias-${new Date().toISOString().slice(0, 10)}.${formato}`;
  descargar(formato === 'pdf' ? exportarPdf(r) : exportarCsv(r), nombre);
  anunciar(`Se descargó ${nombre}.`);
}

/* ===== Conexión con el router ===== */

export function iniciar() {
  const vista = seccion();
  vista.addEventListener('click', (evento) => {
    const chip = evento.target.closest('[data-periodo]');
    if (chip) {
      estado.periodo = Number(chip.dataset.periodo);
      pintar({ anunciarCambio: true });
      return;
    }
    const exportar = evento.target.closest('[data-accion="exportar-reporte"]');
    if (exportar) abrirExportar(exportar);
  });
  $('#reporte-edificio').addEventListener('change', (evento) => {
    estado.edificio = evento.target.value;
    pintar({ anunciarCambio: true });
  });
  $('#incluir-ejemplo').addEventListener('change', (evento) => {
    estado.ejemplo = evento.target.checked;
    pintar({ anunciarCambio: true });
  });
  $('[data-formulario="exportar"]').addEventListener('submit', enviarExportar);
}

export async function mostrar({ parte }) {
  campus = await cargarCampus();
  estado.pestana = ['mas-usados', 'zonas'].includes(parte) ? parte : 'uso';
  llenarEdificios();
  pintar();
}
