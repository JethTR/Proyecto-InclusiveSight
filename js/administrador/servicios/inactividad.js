// Cierre de sesión del panel por inactividad: tras 30 minutos sin tocar, hacer clic, escribir ni desplazar la
// pantalla, la sesión se cierra y se vuelve al acceso. Un minuto antes se avisa con «Seguir conectado».
//
// La hora de la última actividad se guarda en localStorage: así cuenta aunque se cierre la pestaña (al volver
// después del límite, la sesión ya venció) y la actividad en una pestaña del panel vale para todas.
// Sin servidor esto es un control del navegador; con backend lo haría el servidor al vencer la sesión.

import { leer, guardar, borrar } from '../../compartido/servicios/almacenamiento.js';
import { cerrarSesion, usuarioActual } from '../../compartido/servicios/cuenta.js';
import { anunciar } from '../../compartido/servicios/anuncios.js';

export const MINUTOS_INACTIVIDAD = 30;
const LIMITE = MINUTOS_INACTIVIDAD * 60_000;
const AVISO = 60_000;               // el aviso aparece 1 minuto antes
const GUARDAR_CADA = 5_000;         // no se escribe en localStorage en cada movimiento
const CLAVE = 'actividad-panel';
// sessionStorage: motivo que muestra la pantalla de acceso al volver
export const MOTIVO_CIERRE = 'inclusivesight:panel-cerrado';

export function registrarActividad() {
  guardar(CLAVE, Date.now());
}

export function olvidarActividad() {
  borrar(CLAVE);
}

function cerrarPorInactividad() {
  cerrarSesion('panel');
  olvidarActividad();
  try {
    sessionStorage.setItem(MOTIVO_CIERRE, 'inactividad');
  } catch {
    // Sin sessionStorage solo se pierde el mensaje en la pantalla de acceso
  }
  location.replace('index.html');
}

/** Empieza a vigilar la actividad en panel.html. dialogo: el aviso «Tu sesión se cerrará…». */
export function vigilarInactividad(dialogo) {
  if (leer(CLAVE, null) === null) registrarActividad();
  // Se volvió al panel después del límite (pestaña cerrada o computadora suspendida)
  if (Date.now() - leer(CLAVE) >= LIMITE) {
    cerrarPorInactividad();
    return;
  }

  let ultimaEscritura = 0;
  const actividad = () => {
    if (dialogo.open) return; // con el aviso abierto hay que elegir «Seguir conectado»
    const ahora = Date.now();
    if (ahora - ultimaEscritura < GUARDAR_CADA) return;
    ultimaEscritura = ahora;
    registrarActividad();
  };
  for (const evento of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll']) {
    window.addEventListener(evento, actividad, { capture: true, passive: true });
  }

  // «Seguir conectado» o Esc: cuenta como actividad
  dialogo.addEventListener('close', () => {
    registrarActividad();
    ultimaEscritura = Date.now();
  });

  const segundos = dialogo.querySelector('[data-dato="segundos-inactividad"]');
  setInterval(() => {
    // Se cerró la sesión en otra pestaña
    if (!usuarioActual('panel')) {
      location.replace('index.html');
      return;
    }
    const ultima = leer(CLAVE, null) ?? Date.now();
    const resto = LIMITE - (Date.now() - ultima);
    if (resto <= 0) {
      cerrarPorInactividad();
      return;
    }
    if (resto <= AVISO) {
      // El número cambia cada segundo sin anunciarse (no es una región aria-live); se anuncia una vez al abrir
      segundos.textContent = String(Math.ceil(resto / 1000));
      if (!dialogo.open) {
        dialogo.showModal();
        anunciar(`Tu sesión se cerrará en un minuto por inactividad. Elige «Seguir conectado» para continuar.`);
      }
    } else if (dialogo.open) {
      // Hubo actividad en otra pestaña del panel
      dialogo.close();
    }
  }, 1000);
}
