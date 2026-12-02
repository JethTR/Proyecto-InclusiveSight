// Patrones de vibración (HU-0015, HU-0017, HU-0028) con la Vibration API, o con una alarma sonora.
// La vibración funciona en Android; en computadoras e iPhone el navegador no vibra. Por eso cada aviso (avisar)
// puede salir como vibración, como alarma sonora (js/estudiante/servicios/alarma.js) o las dos, según lo elegido
// en Ajustes → Vibración y alarma. Si no se eligió nada, vibra cuando el dispositivo puede y, si no, suena la alarma.

import { leerPreferencias } from './preferencias.js';
import { sonar, puedeSonar } from './alarma.js';

// Duraciones en milisegundos: vibra, pausa, vibra...
export const PATRONES = {
  izquierda: { nombre: 'Giro a la izquierda', detalle: 'dos pulsos cortos', ms: [150, 120, 150] },
  derecha: { nombre: 'Giro a la derecha', detalle: 'un pulso largo', ms: [600] },
  llegada: { nombre: 'Llegada al destino', detalle: 'tres pulsos', ms: [200, 120, 200, 120, 200] },
  riesgo: { nombre: 'Alerta de riesgo', detalle: 'vibración continua fuerte', ms: [1500] },
  // Patrón de prueba de la pantalla Intensidad de vibración (7.2)
  prueba: { nombre: 'Prueba', detalle: 'dos pulsos', ms: [350, 200, 350] },
};

// Tipo de pulso: alarga o acorta cada vibración
const DURACION = { largo: 1.5, medio: 1, suave: 0.6 };

// Intensidad: la Vibration API no deja cambiar la fuerza del motor. Antes se simulaba prendiéndolo y apagándolo
// cada 40 ms, pero muchos celulares Android ignoran pulsos tan cortos y no vibraban. Ahora la intensidad
// alarga o acorta cada vibración (más tiempo encendido se siente más fuerte) y Alta además acorta las pausas.
const FUERZA = { 1: 0.6, 2: 1, 3: 1.4 };
const PAUSA = { 1: 1.2, 2: 1, 3: 0.8 };
const MINIMO_MS = 80; // por debajo de esto varios motores no llegan a arrancar

/**
 * Por qué este dispositivo no puede vibrar desde el navegador, o null si puede.
 * Chrome de escritorio tiene navigator.vibrate pero no tiene motor de vibración: por eso también se mira
 * si la pantalla es táctil. Safari (iPhone y Mac) no tiene la Vibration API.
 */
export function motivoSinVibracion() {
  if (!('vibrate' in navigator)) {
    return /iPhone|iPad|iPod/.test(navigator.userAgent)
      ? 'El iPhone no permite que las páginas web vibren. En un celular Android sí vibra.'
      : 'Este navegador no permite vibrar. Prueba con Chrome en un celular Android.';
  }
  if (!matchMedia('(any-pointer: coarse)').matches) {
    return 'Las computadoras no vibran. Abre la app en tu celular para sentir la vibración.';
  }
  return null;
}

export function puedeVibrar() {
  return motivoSinVibracion() === null;
}

/** "vibracion", "alarma" o "ambas": lo elegido en ajustes o, si no se eligió, lo que puede hacer el dispositivo. */
export function avisoElegido(preferencias = leerPreferencias()) {
  return preferencias.aviso ?? (puedeVibrar() ? 'vibracion' : 'alarma');
}

/** Duraciones del patrón con el tipo de pulso y la intensidad elegidos (las usan la vibración y la alarma). */
function duraciones(patron, pulso, nivel) {
  const esRiesgo = patron === 'riesgo';
  const factor = esRiesgo ? 1 : (DURACION[pulso] ?? 1) * (FUERZA[nivel] ?? 1);
  const pausa = esRiesgo ? 1 : PAUSA[nivel] ?? 1;
  return PATRONES[patron].ms.map((d, i) => (i % 2 === 0
    ? Math.max(MINIMO_MS, Math.round(d * factor))
    : Math.round(d * pausa)));
}

/**
 * Avisa con un patrón por vibración, alarma sonora o ambas. Respeta el modo "solo voz", el tipo de pulso,
 * la intensidad y el tono elegidos, salvo en la alerta de riesgo, que siempre avisa (CA066, CA075).
 * forzar: avisa aunque el modo sea "solo voz" (prácticas y pruebas).
 * aviso, pulso, intensidad y tono: los que se están probando en ajustes, antes de guardarlos.
 * Devuelve { vibro, sono }: si el navegador aceptó vibrar y si pudo sonar.
 */
export function avisar(patron, { forzar = false, aviso, pulso, intensidad, tono } = {}) {
  const resultado = { vibro: false, sono: false };
  if (!PATRONES[patron]) return resultado;
  const preferencias = leerPreferencias();
  if (!forzar && patron !== 'riesgo' && preferencias.modo === 'voz') return resultado;
  const forma = aviso ?? avisoElegido(preferencias);
  const nivel = intensidad ?? preferencias.intensidad;
  if (forma !== 'alarma') resultado.vibro = vibrar(patron, { pulso, intensidad: nivel });
  if (forma !== 'vibracion' && puedeSonar()) {
    const ms = duraciones(patron, pulso ?? preferencias.pulso, nivel);
    resultado.sono = sonar(ms, { tono: tono ?? preferencias.tono, intensidad: nivel, sirena: patron === 'riesgo' });
  }
  return resultado;
}

/**
 * Solo vibra (sin alarma) con el tipo de pulso y la intensidad indicados o los guardados. La usa avisar(),
 * que ya revisó el modo de guía. La alerta de riesgo siempre vibra continua y al máximo.
 * Devuelve true si el navegador aceptó vibrar.
 */
function vibrar(patron, { pulso, intensidad } = {}) {
  if (!puedeVibrar()) return false;
  // El navegador no deja vibrar hasta que la persona toca la página por primera vez
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
  const preferencias = leerPreferencias();
  const ms = duraciones(patron, pulso ?? preferencias.pulso, intensidad ?? preferencias.intensidad);
  // No se llama antes a navigator.vibrate(0): una llamada nueva ya reemplaza la vibración en curso, y cancelar
  // justo antes de vibrar hacía que en algunos Android la segunda orden se perdiera.
  return navigator.vibrate(ms);
}
