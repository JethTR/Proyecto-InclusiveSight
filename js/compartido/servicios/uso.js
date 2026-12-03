// Registro anónimo de uso para los reportes del panel (HU-0045 a HU-0047, CA110, CA169).
// La app del estudiante anota aquí cada ruta iniciada y completada, cada pedido de ayuda, cada desvío y cada vez
// que no se detectó un punto de referencia. El panel lo lee para armar los reportes.
//
// Los eventos son anónimos: no llevan nombre ni correo, solo un identificador al azar ("u") que sirve para contar
// estudiantes distintos sin saber quiénes son. Se guardan por campus en este navegador (localStorage); cuando haya
// backend, basta con enviarlos al servidor en registrarEvento y pedirlos en leerEventos.
//
// Evento: { t: fecha ISO, tipo, u?, destino?, origen?, modo?, segundos?, ayuda?, zona? }
//   tipo: ruta-iniciada | ruta-completada | ayuda | desvio | sin-senal
//   zona: { id, nombre, edificio, piso } — el punto de referencia más cercano a donde pasó

import { leer, guardar } from './almacenamiento.js';
import { elementos, buscarElemento } from '../mapa/geojson.js';

const MAX_EVENTOS = 5000;
const clave = (sedeId) => `uso:${sedeId}`;

export function leerEventos(sedeId) {
  return leer(clave(sedeId), []);
}

export function registrarEvento(sedeId, tipo, datos = {}) {
  const lista = leerEventos(sedeId);
  lista.push({ t: new Date().toISOString(), tipo, ...datos });
  guardar(clave(sedeId), lista.slice(-MAX_EVENTOS));
}

/** Zona de un punto de referencia del mapa: { id, nombre, edificio, piso }. */
export function zonaDePunto(mapa, punto) {
  if (!punto) return null;
  const p = punto.properties;
  const edificio = buscarElemento(mapa, 'edificio', p.edificio)?.properties.nombre ?? 'Exteriores';
  return { id: p.id, nombre: p.referencia ?? p.id, edificio, edificioId: p.edificio ?? null, piso: p.piso };
}

/**
 * Zona donde está un nodo del grafo: el punto de referencia más cercano de su piso (o de cualquier piso si en ese
 * no hay ninguno). Así los desvíos y las ayudas se agrupan por lugares que el coordinador reconoce.
 */
export function zonaCercana(mapa, grafo, nodoId) {
  const nodo = grafo?.nodos.get(nodoId);
  if (!nodo) return null;
  const puntos = elementos(mapa, 'punto');
  const delPiso = puntos.filter((f) => f.properties.piso === nodo.piso);
  let mejor = null;
  for (const f of delPiso.length ? delPiso : puntos) {
    const [x, y] = grafo.proyeccion.aXY(f.geometry.coordinates);
    const d = Math.hypot(x - nodo.x, y - nodo.y);
    if (!mejor || d < mejor.d) mejor = { d, f };
  }
  return zonaDePunto(mapa, mejor?.f);
}
