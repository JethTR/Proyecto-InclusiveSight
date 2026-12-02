// Almacén del campus: el mapa GeoJSON (con sus puntos de referencia) y los datos que no son del mapa
// (categorías, avisos y la ubicación simulada). Lo usan las dos aplicaciones:
// - El administrador guarda aquí sus cambios (en este navegador) y puede exportar el mapa.
// - El estudiante lee de aquí; si el administrador no guardó nada, se usan los archivos de assets/datos/.
// Hay varios campus (js/compartido/servicios/sedes.js). El panel edita el campus principal; el estudiante ve
// el que eligió. Los cambios del panel solo se aplican al campus principal.
// Cuando haya backend, basta con cambiar estas funciones.

import { leer, guardar, borrar } from './almacenamiento.js';
import { cargarSedes, urlDatos } from './sedes.js';

const CLAVE = 'campus';
const MAX_ACTIVIDAD = 20;

async function leerArchivo(url, porDefecto) {
  try {
    const respuesta = await fetch(url);
    return respuesta.ok ? await respuesta.json() : porDefecto;
  } catch {
    return porDefecto;
  }
}

/**
 * { mapa, categorias, avisos, ubicacionSimulada, actividad } de una sede (por defecto, la principal).
 * Lo que guardó el administrador en este navegador solo reemplaza al campus principal.
 */
export async function cargarCampus(sede) {
  const sedes = await cargarSedes();
  const elegida = sede ?? sedes[0];
  if (elegida.id === sedes[0].id) {
    const guardado = leer(CLAVE);
    if (guardado) return guardado;
  }
  const [mapa, datos] = await Promise.all([
    leerArchivo(urlDatos(elegida.mapa), { type: 'FeatureCollection', features: [] }),
    leerArchivo(urlDatos(elegida.datos), {}),
  ]);
  return { categorias: [], avisos: [], ubicacionSimulada: null, actividad: [], ...datos, mapa };
}

export function hayCambiosGuardados() {
  return leer(CLAVE) !== null;
}

/** Guarda el campus y anota el evento en la actividad reciente del panel (9.1). */
export function guardarCampus(campus, evento) {
  if (evento) {
    campus.actividad = [{ fecha: new Date().toISOString(), ...evento }, ...(campus.actividad ?? [])].slice(0, MAX_ACTIVIDAD);
  }
  guardar(CLAVE, campus);
}

/** Vuelve a los archivos del repositorio (borra lo que guardó el administrador en este navegador). */
export function restablecerCampus() {
  borrar(CLAVE);
}

/** Descarga el mapa como campus.geojson, listo para reemplazar assets/datos/campus.geojson. */
export function exportarMapa(campus) {
  const texto = JSON.stringify(campus.mapa, null, 2);
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(new Blob([texto], { type: 'application/geo+json' }));
  enlace.download = 'campus.geojson';
  enlace.click();
  URL.revokeObjectURL(enlace.href);
}
