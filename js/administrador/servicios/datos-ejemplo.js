// Datos de ejemplo para los reportes (10.1 a 10.3), con el mismo formato que el registro anónimo de uso
// (js/compartido/servicios/uso.js). Sirven para que los reportes muestren cifras en el sitio publicado aunque nadie
// haya usado la app en este navegador. El panel siempre los marca como «Datos de ejemplo» y se pueden quitar.
//
// Se generan a partir del mapa del campus (sus destinos y puntos de referencia) con un generador al azar con
// semilla: para el mismo campus y el mismo día dan siempre las mismas cifras.

import { elementos } from '../../compartido/mapa/geojson.js';
import { zonaDePunto } from '../../compartido/servicios/uso.js';
import { bateriaDe } from './estado-puntos.js';

const DIAS = 182;                      // un semestre hacia atrás
const POR_DIA_SEMANA = [0.15, 1, 1.1, 1.05, 0.95, 0.8, 0.35]; // domingo a sábado
const MODOS = [['voz-vibracion', 0.58], ['voz', 0.27], ['vibracion', 0.15]];
const PREFERIDAS = ['biblioteca', 'cafeterias', 'comedores', 'aulas-magnas'];

/** Generador de números al azar entre 0 y 1 con semilla (mulberry32). */
function generador(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function semillaDe(texto) {
  let h = 2166136261;
  for (const c of texto) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function elegirPonderado(azar, opciones) {
  const total = opciones.reduce((s, [, peso]) => s + peso, 0);
  let x = azar() * total;
  for (const [valor, peso] of opciones) {
    x -= peso;
    if (x <= 0) return valor;
  }
  return opciones.at(-1)[0];
}

const cache = new Map();

/** Eventos de ejemplo de los últimos 182 días para un campus cargado con cargarCampus. */
export function eventosDeEjemplo(campus, hoy = new Date()) {
  const dia = hoy.toISOString().slice(0, 10);
  const llave = `${campus.sede?.id}|${dia}`;
  if (cache.has(llave)) return cache.get(llave);

  const { mapa } = campus;
  const destinos = elementos(mapa, 'destino');
  const puntos = elementos(mapa, 'punto');
  if (!destinos.length || !puntos.length) return [];

  const azar = generador(semillaDe(`${campus.sede?.id}|${dia}`));
  // Popularidad: biblioteca, cafeterías y comedores primero; el resto, en un orden al azar que baja de a poco
  const pesos = destinos
    .map((f) => ({ f, orden: (PREFERIDAS.includes(f.properties.categoria) ? 0 : 1) + azar() }))
    .sort((a, b) => a.orden - b.orden)
    .map(({ f }, i) => [f, 1 / (i + 1) ** 0.8]);
  const entradas = puntos.filter((p) => /entrada/i.test(p.properties.referencia ?? ''));
  const origenes = (entradas.length ? entradas : puntos).map((p, i) => [p, 1 / (i + 1)]);
  // Zonas: una con muchas incidencias (desvíos y ayudas) y una sin cobertura (el punto inactivo o con menos batería)
  const zonas = puntos.map((p) => zonaDePunto(mapa, p));
  const sinCobertura = zonaDePunto(mapa, [...puntos].sort((a, b) =>
    (a.properties.activo === false ? -1 : 0) - (b.properties.activo === false ? -1 : 0)
    || (bateriaDe(a) ?? 100) - (bateriaDe(b) ?? 100))[0]);
  // La zona con más desvíos y ayudas es otra (si el campus tiene más de un punto)
  const otras = zonas.filter((z) => z.id !== sinCobertura.id);
  const problematica = (otras.length ? otras : zonas)[Math.floor(azar() * (otras.length || zonas.length))];
  const zonaIncidencia = () => (azar() < 0.55 ? problematica : zonas[Math.floor(azar() * zonas.length)]);

  const base = 18 + Math.min(destinos.length, 60) * 0.7; // rutas por día hábil
  const estudiantes = Math.round(base * 9);
  const eventos = [];
  const medianoche = new Date(hoy);
  medianoche.setHours(0, 0, 0, 0);

  for (let d = DIAS - 1; d >= 0; d -= 1) {
    const fecha = new Date(medianoche);
    fecha.setDate(fecha.getDate() - d);
    const cantidad = Math.round(base * POR_DIA_SEMANA[fecha.getDay()] * (0.8 + 0.4 * azar()));
    for (let i = 0; i < cantidad; i += 1) {
      const momento = new Date(fecha);
      momento.setMinutes(7 * 60 + Math.floor(azar() * 13 * 60));
      if (momento > hoy) continue;
      const t = momento.toISOString();
      const destino = elegirPonderado(azar, pesos).properties.id;
      const origen = elegirPonderado(azar, origenes).properties.id;
      const u = `ejemplo-${Math.floor(azar() * estudiantes)}`;
      eventos.push({ t, tipo: 'ruta-iniciada', u, destino, origen, modo: elegirPonderado(azar, MODOS), ejemplo: true });
      const desvio = azar() < 0.06;
      const ayuda = azar() < 0.04;
      if (desvio) eventos.push({ t, tipo: 'desvio', u, destino, zona: zonaIncidencia(), ejemplo: true });
      if (ayuda) eventos.push({ t, tipo: 'ayuda', u, destino, zona: zonaIncidencia(), ejemplo: true });
      if (azar() < 0.93) {
        const segundos = Math.round(120 + azar() * 300 + (desvio ? 90 : 0));
        eventos.push({ t, tipo: 'ruta-completada', u, destino, origen, segundos, ayuda, ejemplo: true });
      }
    }
    // Pérdidas de señal: casi siempre en la zona sin cobertura
    const perdidas = Math.floor(azar() * 3);
    for (let i = 0; i < perdidas; i += 1) {
      const momento = new Date(fecha);
      momento.setMinutes(7 * 60 + Math.floor(azar() * 13 * 60));
      if (momento > hoy) continue;
      const zona = azar() < 0.8 ? sinCobertura : zonas[Math.floor(azar() * zonas.length)];
      eventos.push({ t: momento.toISOString(), tipo: 'sin-senal', zona, ejemplo: true });
    }
  }
  cache.set(llave, eventos);
  return eventos;
}
