// Alarma sonora: reemplaza a la vibración donde el navegador no puede vibrar (iPhone, computadoras)
// o cuando la persona la prefiere. Reproduce los mismos patrones que la vibración como pitidos con la Web Audio API:
// cada tramo de "vibra" es un pitido y cada pausa es silencio. Se configura en Ajustes → Vibración y alarma:
// tono (grave, medio o agudo), duración (tipo de pulso) y volumen (intensidad).

// Frecuencias en Hz: se eligieron para oírse bien en el parlante de un celular
const FRECUENCIA = { grave: 440, medio: 660, agudo: 990 };
// Volumen por intensidad (1 baja, 2 media, 3 alta)
const VOLUMEN = { 1: 0.2, 2: 0.45, 3: 0.8 };
// La alerta de riesgo es una sirena: alterna dos tonos cada SIRENA_MS
const SIRENA_MS = 250;

let contexto = null;
let sonando = [];

function obtenerContexto() {
  const Contexto = window.AudioContext ?? window.webkitAudioContext;
  if (!Contexto) return null;
  contexto ??= new Contexto();
  if (contexto.state === 'suspended') contexto.resume();
  return contexto;
}

export function puedeSonar() {
  return Boolean(window.AudioContext ?? window.webkitAudioContext);
}

/**
 * Safari (iPhone) solo deja sonar audio después de que la persona toca la página: en el primer toque se activa
 * el audio con un sonido vacío. También se pide que el sonido sea de reproducción, así se oye aunque el iPhone
 * tenga el interruptor de silencio activado (Safari 16.4 o posterior).
 */
export function prepararAlarma() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  } catch {
    // Navegador sin control de la sesión de audio
  }
  const activar = () => {
    const c = obtenerContexto();
    if (!c) return;
    const fuente = c.createBufferSource();
    fuente.buffer = c.createBuffer(1, 1, 22050);
    fuente.connect(c.destination);
    fuente.start(0);
  };
  for (const evento of ['pointerdown', 'keydown']) document.addEventListener(evento, activar, { once: true, capture: true });
}

export function callarAlarma() {
  for (const oscilador of sonando) {
    try {
      oscilador.stop();
    } catch {
      // Ya terminó
    }
  }
  sonando = [];
}

/**
 * Suena un patrón: ms = [suena, silencio, suena…] en milisegundos (los mismos de la vibración).
 * Devuelve true si el navegador pudo reproducirlo.
 */
export function sonar(ms, { tono = 'medio', intensidad = 2, sirena = false } = {}) {
  const c = obtenerContexto();
  if (!c) return false;
  callarAlarma();
  const volumen = c.createGain();
  volumen.gain.value = VOLUMEN[intensidad] ?? VOLUMEN[2];
  volumen.connect(c.destination);
  const frecuencia = FRECUENCIA[tono] ?? FRECUENCIA.medio;

  let t = c.currentTime + 0.03;
  ms.forEach((duracionMs, i) => {
    const duracion = duracionMs / 1000;
    if (i % 2 === 0) {
      const oscilador = c.createOscillator();
      const envolvente = c.createGain();
      oscilador.type = 'square';
      oscilador.frequency.setValueAtTime(frecuencia, t);
      if (sirena) {
        let alto = true;
        for (let s = SIRENA_MS / 1000; s < duracion; s += SIRENA_MS / 1000) {
          oscilador.frequency.setValueAtTime(alto ? frecuencia * 1.5 : frecuencia, t + s);
          alto = !alto;
        }
      }
      // Sube y baja en 10 ms para que no suene un "clic" al empezar y al terminar
      envolvente.gain.setValueAtTime(0, t);
      envolvente.gain.linearRampToValueAtTime(0.5, t + 0.01);
      envolvente.gain.setValueAtTime(0.5, Math.max(t + 0.01, t + duracion - 0.01));
      envolvente.gain.linearRampToValueAtTime(0, t + duracion);
      oscilador.connect(envolvente).connect(volumen);
      oscilador.start(t);
      oscilador.stop(t + duracion + 0.02);
      sonando.push(oscilador);
    }
    t += duracion;
  });
  return true;
}
