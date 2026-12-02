// Arranque de app.html: pone el modo (invitado o registrado), los datos del usuario,
// conecta los componentes comunes y "Cerrar sesión", y arranca el router.

import { usuarioActual, cerrarSesion } from '../compartido/servicios/cuenta.js';
import { iniciarCampos } from '../compartido/componentes/campo.js';
import { iniciarDialogosDeAyuda } from '../compartido/componentes/dialogo.js';
import { iniciarInterruptores } from '../compartido/componentes/interruptor.js';
import { cargarDatos, buscarDestino } from '../compartido/servicios/datos.js';
import { anunciar } from '../compartido/servicios/anuncios.js';
import { decir } from './servicios/voz.js';
import { avisar } from './servicios/vibracion.js';
import { prepararAlarma } from './servicios/alarma.js';
import { sedeElegida, AVISO_CAMBIO_SEDE } from '../compartido/servicios/sedes.js';
import { leerNotificaciones } from './servicios/preferencias.js';
import { vigilar } from './servicios/recordatorios.js';
import { iniciarRouter } from '../compartido/nucleo/router.js';

// Fragmentos HTML (en pages/estudiante/, junto a app.html)
const RUTA_GUIADA = 'ruta-guiada.html';
const REGISTRADO = 'registrado.html';

// CSS y JS de cada función, relativos a este archivo (js/estudiante/app.js)
const rutaEstilo = (funcion) => new URL(`../../css/estudiante/${funcion}.css`, import.meta.url).href;
const rutaModulo = (funcion) => new URL(`funciones/${funcion}/${funcion}.js`, import.meta.url).href;

// Vistas de la app: función que las maneja, fragmento HTML si no están en app.html y si requieren cuenta
const VISTAS = {
  tutorial: { funcion: 'ayuda' },
  buscar: { funcion: 'busqueda' },
  destino: { funcion: 'busqueda' },
  ajustes: { funcion: 'ajustes' },
  'modo-guia': { funcion: 'ajustes' },
  intensidad: { funcion: 'ajustes' },
  instrucciones: { funcion: 'ajustes' },
  campus: { funcion: 'ajustes' },
  ruta: { funcion: 'ruta-guiada', fragmento: RUTA_GUIADA },
  guia: { funcion: 'ruta-guiada', fragmento: RUTA_GUIADA },
  'contacto-emergencia': { funcion: 'ruta-guiada', fragmento: RUTA_GUIADA },
  'mis-rutas': { funcion: 'mis-rutas', fragmento: REGISTRADO, requiereCuenta: true },
  avisos: { funcion: 'avisos', fragmento: REGISTRADO, requiereCuenta: true },
  cuenta: { funcion: 'cuenta', fragmento: REGISTRADO, requiereCuenta: true },
  // Lo que ve el invitado en lugar de mis-rutas, avisos y cuenta
  'sin-cuenta': { funcion: 'sin-cuenta' },
};

const usuario = usuarioActual();
document.body.dataset.modo = usuario ? 'registrado' : 'invitado';

/** Llena el nombre y el correo del usuario (también en los fragmentos que se cargan después). */
function llenarUsuario() {
  if (!usuario) return;
  for (const el of document.querySelectorAll('[data-dato="usuario-nombre"]')) el.textContent = usuario.nombre;
  for (const el of document.querySelectorAll('[data-dato="usuario-correo"]')) el.textContent = usuario.correo;
}

llenarUsuario();
document.addEventListener('fragmento-cargado', llenarUsuario);

iniciarCampos();
iniciarDialogosDeAyuda();
iniciarInterruptores();
// La alarma sonora (en lugar de la vibración) necesita que el audio se active con el primer toque
prepararAlarma();

/** Nombre del campus elegido: en el inicio y en ajustes (también en los fragmentos que se cargan después). */
async function llenarSede() {
  const sede = await sedeElegida();
  for (const el of document.querySelectorAll('[data-dato="sede-nombre"]')) el.textContent = sede.nombre;
}

llenarSede();
document.addEventListener('fragmento-cargado', llenarSede);

// Al cambiar de campus la app se recarga (ajustes.js); después de recargar se avisa en qué campus está
try {
  const cambio = sessionStorage.getItem(AVISO_CAMBIO_SEDE);
  if (cambio) {
    sessionStorage.removeItem(AVISO_CAMBIO_SEDE);
    setTimeout(() => {
      anunciar(cambio);
      decir(cambio, { forzar: true });
    }, 600);
  }
} catch {
  // Sin sessionStorage no hay aviso; el nombre del campus igual se ve en pantalla
}

document.addEventListener('click', (evento) => {
  if (evento.target.closest('[data-accion="cerrar-sesion"]')) {
    cerrarSesion();
    location.href = 'index.html';
    return;
  }
  // "Escuchar ayuda": lee en voz alta el texto de ayuda del mismo cuadro
  const escuchar = evento.target.closest('[data-accion="escuchar-ayuda"]');
  if (escuchar) {
    const texto = escuchar.closest('dialog, .tarjeta')?.querySelector('p')?.textContent;
    if (texto) decir(texto, { forzar: true });
  }
});

/** Recordatorios (HU-0007): mientras la app está abierta, avisa según el canal que eligió la persona (CA035). */
async function vigilarRecordatorios() {
  const datos = await cargarDatos();
  vigilar({
    tiempoDe: (id) => buscarDestino(datos, id)?.tiempo ?? 0,
    alAvisar: (recordatorio) => {
      const notificaciones = leerNotificaciones();
      if (!notificaciones.recordatorios) return;
      const destino = buscarDestino(datos, recordatorio.destino);
      const texto = `Recordatorio: sal ahora hacia ${destino?.nombre ?? 'tu destino'} para llegar a las ${recordatorio.hora}.`;
      anunciar(texto);
      if (notificaciones.canal === 'voz') decir(texto, { forzar: true });
      if (notificaciones.canal !== 'pantalla') avisar('llegada', { forzar: true });
    },
  });
}

if (usuario) vigilarRecordatorios();

iniciarRouter({
  vistas: VISTAS,
  vistaInicial: 'buscar',
  esRegistrado: Boolean(usuario),
  acceso: 'auth.html#iniciar-sesion',
  vistaSinCuenta: 'sin-cuenta',
  rutaEstilo,
  rutaModulo,
});
