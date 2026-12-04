// Vistas ajustes (7.1), modo-guia (7.2), intensidad (7.2, vibración y alarma), instrucciones (7.3) y campus.
// En la web se usa la misma estructura que en el celular: la lista de 7.1 lleva a cada pantalla.
// - Modo de guía: voz y vibración, solo vibración o solo voz.
// - Vibración y alarma: cómo avisar (vibración, alarma sonora o ambas), tono de la alarma, tipo de pulso
//   (largo, medio, suave) y la barra de intensidad (en la alarma es el volumen).
// - Instrucciones: nivel de detalle y velocidad de la voz (x0.5 a x2).
// - Campus: en qué campus está la persona (cambia destinos, mapa y rutas; la app se recarga).
// Las vistas comparten este archivo porque editan los mismos datos (js/estudiante/servicios/preferencias.js).
// El invitado también puede cambiarlas: se guardan solo en este dispositivo.

import { anunciar } from '../../../compartido/servicios/anuncios.js';
import { llenar, clonar } from '../../../compartido/componentes/plantillas.js';
import { cargarSedes, sedeElegida, elegirSede, AVISO_CAMBIO_SEDE } from '../../../compartido/servicios/sedes.js';
import { NOMBRES, multiplicador, leerPreferencias, guardarPreferencias } from '../../servicios/preferencias.js';
import { leerContacto } from '../../servicios/contacto-emergencia.js';
import { avisar, avisoElegido, motivoSinVibracion, PATRONES } from '../../servicios/vibracion.js';
import { decir, puedeHablar } from '../../servicios/voz.js';

const $ = (selector, raiz = document) => raiz.querySelector(selector);

// Frases de prueba de 7.3: las mismas que muestra cada opción
const EJEMPLOS = {
  breves: 'Gira a la derecha',
  detalladas: 'Gira a la derecha y avanza 20 metros por el pasillo',
};

/* ===== Radios y niveles ===== */

function marcarRadio(formulario, nombre, valor) {
  const radio = formulario.querySelector(`input[name="${nombre}"][value="${valor}"]`);
  if (radio) radio.checked = true;
}

function radioElegido(formulario, nombre) {
  return formulario.querySelector(`input[name="${nombre}"]:checked`)?.value;
}

/** Texto de cada nivel: "Media" para la intensidad y "Normal · x1" para la velocidad. */
const TEXTO_NIVEL = {
  'nivel-intensidad': (valor) => NOMBRES.intensidad[valor],
  'nivel-velocidad': (valor) => `${NOMBRES.velocidad(valor)} · ${multiplicador(valor)}`,
};

/** Pone el valor en el control deslizante (dentro de su mínimo y máximo), su texto visible y su aria-valuetext. */
function ponerNivel(control, valor) {
  const min = Number(control.min);
  const max = Number(control.max);
  const paso = Number(control.step) || 1;
  const nivel = Math.min(max, Math.max(min, Math.round(Number(valor) / paso) * paso));
  control.value = nivel;
  const texto = TEXTO_NIVEL[control.id](nivel);
  control.setAttribute('aria-valuetext', texto.replace(' · ', ', '));
  const salida = document.querySelector(`output[for="${control.id}"]`);
  if (salida) salida.textContent = texto;
  return nivel;
}

/* ===== Cargar valores en cada vista ===== */

/** "Alarma sonora · tono medio · intensidad media" o "Vibración · pulso medio · intensidad media". */
function resumenAviso(p) {
  const aviso = avisoElegido(p);
  const detalle = aviso === 'vibracion' ? NOMBRES.pulso[p.pulso] : NOMBRES.tono[p.tono];
  return `${NOMBRES.aviso[aviso]} · ${detalle.toLowerCase()} · intensidad ${NOMBRES.intensidad[p.intensidad].toLowerCase()}`;
}

function mostrarAjustes() {
  const p = leerPreferencias();
  const contacto = leerContacto();

  llenar($('#vista-ajustes'), {
    'ajuste-modo': NOMBRES.modo[p.modo],
    'ajuste-intensidad': resumenAviso(p),
    'ajuste-instrucciones': `${NOMBRES.detalle[p.detalle]} · velocidad ${NOMBRES.velocidad(p.velocidadVoz).toLowerCase()} (${multiplicador(p.velocidadVoz)})`,
    'ajuste-contacto': contacto?.nombre ?? '',
  });
}

function mostrarModoGuia() {
  ocultarGuardado($('[data-formulario="modo-guia"]'));
  marcarRadio($('[data-formulario="modo-guia"]'), 'modo', leerPreferencias().modo);
}

function mostrarIntensidad() {
  const p = leerPreferencias();
  const formulario = $('[data-formulario="intensidad"]');
  ocultarGuardado(formulario);
  marcarRadio(formulario, 'aviso', avisoElegido(p));
  marcarRadio(formulario, 'tono', p.tono);
  marcarRadio(formulario, 'pulso', p.pulso);
  ponerNivel($('#nivel-intensidad'), p.intensidad);
  actualizarAviso();
  ocultarPrueba('prueba-vibracion');
}

/** El tono solo se ve si hay alarma; si se eligió vibración y el dispositivo no vibra, se recomienda la alarma. */
function actualizarAviso() {
  const aviso = radioElegido($('[data-formulario="intensidad"]'), 'aviso');
  $('[data-mensaje="tono-alarma"]').hidden = aviso === 'vibracion';
  const motivo = aviso === 'alarma' ? null : motivoSinVibracion();
  const nota = $('[data-mensaje="sin-vibracion-ajuste"]');
  nota.hidden = !motivo;
  nota.textContent = motivo ? `${motivo} Te recomendamos la alarma sonora.` : '';
}

function mostrarInstrucciones() {
  const p = leerPreferencias();
  ocultarGuardado($('[data-formulario="instrucciones"]'));
  marcarRadio($('[data-formulario="instrucciones"]'), 'detalle', p.detalle);
  ponerNivel($('#nivel-velocidad'), p.velocidadVoz);
  ocultarPrueba('prueba-voz');
}

/* ===== Guardar ===== */

/**
 * Muestra en pantalla qué se guardó (encima de «Guardar») y lo anuncia al lector de pantalla.
 * Sin formulario (campus sin cambios) solo se anuncia.
 */
function confirmar(formulario, detalle = '') {
  const texto = detalle ? `Ajustes guardados: ${detalle}.` : 'Ajustes guardados.';
  const mensaje = formulario?.querySelector('[data-mensaje="guardado"]');
  if (mensaje) {
    llenar(mensaje, { guardado: texto });
    mensaje.hidden = false;
  }
  anunciar(texto);
}

/** Al cambiar algo después de guardar, el mensaje ya no corresponde: se oculta hasta volver a guardar. */
function ocultarGuardado(formulario) {
  const mensaje = formulario?.querySelector('[data-mensaje="guardado"]');
  if (mensaje) mensaje.hidden = true;
}

function guardarModoGuia(evento) {
  evento.preventDefault();
  const modo = radioElegido(evento.currentTarget, 'modo');
  guardarPreferencias({ modo });
  confirmar(evento.currentTarget, NOMBRES.modo[modo].toLowerCase());
}

function guardarIntensidad(evento) {
  evento.preventDefault();
  guardarPreferencias({
    aviso: radioElegido(evento.currentTarget, 'aviso'),
    tono: radioElegido(evento.currentTarget, 'tono'),
    pulso: radioElegido(evento.currentTarget, 'pulso'),
    intensidad: Number($('#nivel-intensidad').value),
  });
  confirmar(evento.currentTarget, resumenAviso(leerPreferencias()).toLowerCase());
}

function guardarInstrucciones(evento) {
  evento.preventDefault();
  guardarPreferencias({
    detalle: radioElegido(evento.currentTarget, 'detalle'),
    velocidadVoz: Number($('#nivel-velocidad').value),
  });
  const p = leerPreferencias();
  confirmar(evento.currentTarget, `${NOMBRES.detalle[p.detalle].toLowerCase()} · velocidad ${NOMBRES.velocidad(p.velocidadVoz).toLowerCase()} (${multiplicador(p.velocidadVoz)})`);
}

/* ===== Pruebas ===== */

// El resultado de cada prueba se ve en pantalla (role="status" también lo lee el lector de pantalla),
// así se sabe si funcionó o por qué el dispositivo no puede vibrar o hablar.
function mostrarPrueba(nombre, texto, { activa = false } = {}) {
  const mensaje = $(`[data-mensaje="${nombre}"]`);
  mensaje.hidden = false;
  // Se quita y se vuelve a poner la clase para que la animación se repita en cada prueba
  mensaje.classList.remove('prueba-activa');
  void mensaje.offsetWidth;
  mensaje.classList.toggle('prueba-activa', activa);
  llenar(mensaje, { [nombre]: texto });
}

function ocultarPrueba(nombre) {
  const mensaje = $(`[data-mensaje="${nombre}"]`);
  if (mensaje) mensaje.hidden = true;
}

function probarVibracion() {
  const formulario = $('[data-formulario="intensidad"]');
  const aviso = radioElegido(formulario, 'aviso') ?? avisoElegido();
  const tono = radioElegido(formulario, 'tono') ?? 'medio';
  const pulso = radioElegido(formulario, 'pulso') ?? 'medio';
  const intensidad = Number($('#nivel-intensidad').value);
  const eleccion = `${NOMBRES.pulso[pulso].toLowerCase()}, intensidad ${NOMBRES.intensidad[intensidad].toLowerCase()}`;
  // CA065: al elegir el pulso, la intensidad o el tono se reproduce un patrón de prueba
  const { vibro, sono } = avisar('prueba', { forzar: true, aviso, pulso, intensidad, tono });
  const pitidos = PATRONES.prueba.detalle.replace('pulso', 'pitido');

  if (!vibro && !sono) {
    const motivo = motivoSinVibracion();
    // El ícono se mueve para mostrar la prueba aunque no se sienta
    mostrarPrueba('prueba-vibracion', motivo && aviso === 'vibracion'
      ? `${motivo} Elige «Alarma sonora» para recibir los avisos con sonido.`
      : 'El dispositivo no aceptó vibrar ni sonar. Toca la pantalla, sube el volumen y vuelve a tocar «Probar aviso».', { activa: true });
    return;
  }
  const partes = [];
  if (vibro) partes.push(`Vibrando: ${PATRONES.prueba.detalle}, ${eleccion}.`);
  if (sono) partes.push(`Alarma: ${pitidos}, ${NOMBRES.tono[tono].toLowerCase()}, ${eleccion}.`);
  if (vibro) partes.push('Si no lo sientes, revisa que la vibración del celular esté activada y que no esté en ahorro de batería.');
  if (sono) partes.push('Si no lo oyes, sube el volumen.');
  if (aviso !== 'alarma' && !vibro && motivoSinVibracion()) partes.push(motivoSinVibracion());
  mostrarPrueba('prueba-vibracion', partes.join(' '), { activa: true });
  // Igual que en la guía: el aviso va acompañado de voz. Con alarma, la voz espera a que terminen los pitidos
  setTimeout(() => decir(`Probando ${sono ? NOMBRES.aviso[aviso].toLowerCase() : 'vibración'}, ${eleccion}.`, { forzar: true }), sono ? 1800 : 0);
}

function escucharEjemplo() {
  const detalle = radioElegido($('[data-formulario="instrucciones"]'), 'detalle') ?? 'breves';
  const velocidad = Number($('#nivel-velocidad').value);
  if (!puedeHablar()) {
    mostrarPrueba('prueba-voz', 'Este navegador no puede leer en voz alta. Prueba con Chrome, Edge o Safari actualizados.');
    return;
  }
  // CA071: frase de prueba con la velocidad elegida, aunque todavía no se haya guardado
  const frase = decir(EJEMPLOS[detalle], { forzar: true, velocidad });
  const texto = `«${EJEMPLOS[detalle]}», velocidad ${NOMBRES.velocidad(velocidad).toLowerCase()} (${multiplicador(velocidad)}).`;
  mostrarPrueba('prueba-voz', `Reproduciendo ${texto} Si no se oye, sube el volumen y revisa que el celular no esté en silencio.`, { activa: true });
  frase?.addEventListener('end', () => mostrarPrueba('prueba-voz', `Se reprodujo ${texto}`));
  frase?.addEventListener('error', (evento) => {
    if (evento.error === 'interrupted' || evento.error === 'canceled') return;
    mostrarPrueba('prueba-voz', 'No se pudo reproducir la voz. Revisa el volumen y que el dispositivo tenga una voz en español instalada.');
  });
}

/* ===== Campus ===== */

async function mostrarCampus() {
  const [sedes, actual] = await Promise.all([cargarSedes(), sedeElegida()]);
  const lista = $('[data-lista="sedes"]');
  for (const opcion of lista.querySelectorAll('.opcion')) opcion.remove();
  for (const sede of sedes) {
    const copia = clonar('sede', { 'sede-nombre-opcion': sede.nombre, 'sede-detalle': sede.detalle ?? '' });
    const radio = copia.querySelector('input');
    radio.value = sede.id;
    radio.checked = sede.id === actual.id;
    lista.append(copia);
  }
}

/** Guarda el campus y recarga la app: así todas las funciones usan los destinos y el mapa del nuevo campus. */
async function guardarCampus(evento) {
  evento.preventDefault();
  const id = radioElegido(evento.currentTarget, 'sede');
  const actual = await sedeElegida();
  if (!id || id === actual.id) {
    confirmar();
    location.hash = '#buscar';
    return;
  }
  const sede = (await cargarSedes()).find((s) => s.id === id);
  elegirSede(id);
  try {
    sessionStorage.setItem(AVISO_CAMBIO_SEDE, `Ahora estás en ${sede.nombre}. Los destinos y el mapa son de este campus.`);
  } catch {
    // Sin sessionStorage solo se pierde el aviso
  }
  location.replace(`${location.pathname}${location.search}#buscar`);
  location.reload();
}

/* ===== Conexión con el router ===== */

export function iniciar() {
  $('[data-formulario="modo-guia"]').addEventListener('submit', guardarModoGuia);
  $('[data-formulario="intensidad"]').addEventListener('submit', guardarIntensidad);
  $('[data-formulario="instrucciones"]').addEventListener('submit', guardarInstrucciones);
  $('[data-formulario="campus"]').addEventListener('submit', guardarCampus);

  // Cualquier cambio después de guardar oculta la confirmación (aún no está guardado)
  for (const nombre of ['modo-guia', 'intensidad', 'instrucciones']) {
    const formulario = $(`[data-formulario="${nombre}"]`);
    formulario.addEventListener('input', () => ocultarGuardado(formulario));
    formulario.addEventListener('change', () => ocultarGuardado(formulario));
  }

  // Al elegir otra forma de aviso, otro tono o tipo de pulso se prueba al instante
  $('[data-formulario="intensidad"]').addEventListener('change', (evento) => {
    if (evento.target.name === 'aviso') actualizarAviso();
    if (['aviso', 'tono', 'pulso'].includes(evento.target.name)) probarVibracion();
  });

  // Botones − y + de los niveles
  document.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-accion="bajar"], [data-accion="subir"]');
    if (boton) {
      const control = document.getElementById(boton.getAttribute('aria-controls'));
      const paso = (Number(control.step) || 1) * (boton.dataset.accion === 'subir' ? 1 : -1);
      ponerNivel(control, Number(control.value) + paso);
      ocultarGuardado(control.form);
      anunciar(control.getAttribute('aria-valuetext'));
      if (control.id === 'nivel-intensidad') probarVibracion();
      return;
    }
    if (evento.target.closest('[data-accion="probar-vibracion"]')) probarVibracion();
    if (evento.target.closest('[data-accion="escuchar-ejemplo"]')) escucharEjemplo();
  });

  for (const id of Object.keys(TEXTO_NIVEL)) {
    const control = document.getElementById(id);
    control.addEventListener('input', () => ponerNivel(control, control.value));
    if (id === 'nivel-intensidad') control.addEventListener('change', probarVibracion);
  }
}

export function mostrar({ vista }) {
  if (vista === 'ajustes') mostrarAjustes();
  else if (vista === 'modo-guia') mostrarModoGuia();
  else if (vista === 'intensidad') mostrarIntensidad();
  else if (vista === 'instrucciones') mostrarInstrucciones();
  else if (vista === 'campus') mostrarCampus();
}
