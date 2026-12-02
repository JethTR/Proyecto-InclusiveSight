// Almacén del campus: el mapa GeoJSON (con sus puntos de referencia) y los datos que no son del mapa
// (categorías, avisos y la ubicación simulada). Lo usan las dos aplicaciones:
// - El administrador guarda aquí sus cambios (en este navegador) y puede exportar el mapa.
// - El estudiante lee de aquí; si el administrador no guardó nada, se usan los archivos de assets/datos/.
// Hay varios campus (js/compartido/servicios/sedes.js): cada uno se guarda por separado, y cada aplicación
// trabaja con el campus que eligió (el estudiante en la app y el coordinador en el panel).
// Cuando haya backend, basta con cambiar estas funciones.

import { leer, guardar, borrar } from './almacenamiento.js';
import { cargarSedes, sedeElegida, urlDatos } from './sedes.js';

const MAX_ACTIVIDAD = 20;

/** Clave de localStorage de una sede. El campus principal usa "campus", como antes de haber varios. */
function clave(sede) {
  return sede.principal ? 'campus' : `campus:${sede.id}`;
}

async function leerArchivo(url, porDefecto) {
  try {
    const respuesta = await fetch(url);
    return respuesta.ok ? await respuesta.json() : porDefecto;
  } catch {
    return porDefecto;
  }
}

/**
 * { sede, mapa, categorias, avisos, ubicacionSimulada, actividad } de una sede (por defecto, la que eligió esta
 * aplicación). Si el administrador guardó cambios de esa sede en este navegador, se usan esos.
 * sede: { id, nombre, mapa (archivo), principal }.
 */
export async function cargarCampus(sede) {
  const sedes = await cargarSedes();
  const elegida = sede ?? (await sedeElegida());
  const info = { id: elegida.id, nombre: elegida.nombre, mapa: elegida.mapa, principal: elegida.id === sedes[0].id };
  const guardado = leer(clave(info));
  if (guardado) return { ...guardado, sede: info };
  const [mapa, datos] = await Promise.all([
    leerArchivo(urlDatos(elegida.mapa), { type: 'FeatureCollection', features: [] }),
    leerArchivo(urlDatos(elegida.datos), {}),
  ]);
  return { categorias: [], avisos: [], ubicacionSimulada: null, actividad: [], ...datos, mapa, sede: info };
}

/** true si el administrador guardó cambios de esta sede (la de un campus cargado con cargarCampus). */
export function hayCambiosGuardados(sede) {
  return leer(clave(sede)) !== null;
}

/** Guarda el campus (en su sede) y anota el evento en la actividad reciente del panel (9.1). */
export function guardarCampus(campus, evento) {
  if (evento) {
    campus.actividad = [{ fecha: new Date().toISOString(), ...evento }, ...(campus.actividad ?? [])].slice(0, MAX_ACTIVIDAD);
  }
  guardar(clave(campus.sede), campus);
}

/** Vuelve a los archivos del repositorio (borra lo que guardó el administrador de esta sede en este navegador). */
export function restablecerCampus(sede) {
  borrar(clave(sede));
}

/** Descarga el mapa con el nombre de su archivo (ej. campus-norte.geojson), listo para reemplazarlo en assets/datos/. */
export function exportarMapa(campus) {
  const texto = JSON.stringify(campus.mapa, null, 2);
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(new Blob([texto], { type: 'application/geo+json' }));
  enlace.download = campus.sede?.mapa ?? 'campus.geojson';
  enlace.click();
  URL.revokeObjectURL(enlace.href);
}
