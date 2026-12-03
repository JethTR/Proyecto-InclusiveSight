// Anota el uso de la app para los reportes del panel (js/compartido/servicios/uso.js).
// Cada estudiante (o este dispositivo, si es visitante) tiene un identificador al azar que no dice quién es:
// solo permite contar estudiantes distintos (CA169: datos agregados y anónimos).

import { registrarEvento } from '../../compartido/servicios/uso.js';
import { leerDelUsuario, guardarDelUsuario } from './datos-usuario.js';

function idAnonimo() {
  let id = leerDelUsuario('anonimo', null);
  if (!id) {
    id = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    guardarDelUsuario('anonimo', id);
  }
  return id;
}

/** datos: los de cargarDatos() (traen el campus). tipo y extra: ver js/compartido/servicios/uso.js. */
export function registrarUso(datos, tipo, extra = {}) {
  if (!datos?.sede) return;
  registrarEvento(datos.sede.id, tipo, { u: idAnonimo(), ...extra });
}
