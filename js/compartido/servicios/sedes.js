// Campus (sedes). La lista está en assets/datos/sedes.json: cada sede tiene su mapa GeoJSON y su archivo de
// categorías, avisos y ubicación simulada. El primero de la lista es el campus principal (el que se abre si no se
// eligió otro). Cada aplicación guarda en este dispositivo el campus con el que trabaja: la app del estudiante en
// "sede" y el panel del coordinador en "sede-panel" (usarClaveSede), así elegir uno no cambia el otro.

import { leer, guardar } from './almacenamiento.js';

const URL_SEDES = new URL('../../../assets/datos/sedes.json', import.meta.url);
let clave = 'sede';
// sessionStorage: mensaje que se dice después de recargar la app por un cambio de campus
export const AVISO_CAMBIO_SEDE = 'inclusivesight:sede-cambiada';

// Si no se puede leer sedes.json, la app sigue funcionando con el campus de siempre
const PRINCIPAL = { id: 'central', nombre: 'Campus Central', detalle: '', mapa: 'campus.geojson', datos: 'campus.json' };

let carga = null;

export function cargarSedes() {
  carga ??= fetch(URL_SEDES)
    .then((respuesta) => (respuesta.ok ? respuesta.json() : {}))
    .catch(() => ({}))
    .then(({ sedes }) => (Array.isArray(sedes) && sedes.length ? sedes : [PRINCIPAL]));
  return carga;
}

/** El panel guarda su campus aparte del de la app del estudiante. Se llama al arrancar la aplicación. */
export function usarClaveSede(nueva) {
  clave = nueva;
}

/** Sede elegida en este dispositivo, o la principal si no se eligió ninguna (o ya no existe). */
export async function sedeElegida() {
  const sedes = await cargarSedes();
  return sedes.find((s) => s.id === leer(clave)) ?? sedes[0];
}

export async function esPrincipal(sede) {
  return (await cargarSedes())[0].id === sede.id;
}

export function elegirSede(id) {
  guardar(clave, id);
}

/** Dirección de un archivo de assets/datos/ (el mapa o los datos de una sede). */
export function urlDatos(archivo) {
  return new URL(`../../../assets/datos/${archivo}`, import.meta.url);
}
