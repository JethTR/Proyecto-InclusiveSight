// Arranque de panel.html: comprueba la sesión del panel, pone el nombre del usuario, el campus que se administra
// y el contador de alertas, conecta "Cerrar sesión" y arranca el router compartido.

import { usuarioActual, cerrarSesion } from '../compartido/servicios/cuenta.js';
import { cargarCampus } from '../compartido/servicios/campus.js';
import { usarClaveSede, cargarSedes, sedeElegida, elegirSede } from '../compartido/servicios/sedes.js';
import { iniciarCampos } from '../compartido/componentes/campo.js';
import { iniciarInterruptores } from '../compartido/componentes/interruptor.js';
import { llenar } from '../compartido/componentes/plantillas.js';
import { iniciarRouter } from '../compartido/nucleo/router.js';
import { contarPuntos } from './servicios/estado-puntos.js';
import { vigilarInactividad, olvidarActividad } from './servicios/inactividad.js';

// CSS y JS de cada función, relativos a este archivo (js/administrador/app.js)
const rutaEstilo = (funcion) => new URL(`../../css/administrador/${funcion}.css`, import.meta.url).href;
const rutaModulo = (funcion) => new URL(`funciones/${funcion}/${funcion}.js`, import.meta.url).href;

const VISTAS = {
  resumen: { funcion: 'resumen' },
  puntos: { funcion: 'puntos' },
  mapa: { funcion: 'mapa' },
  reportes: { funcion: 'reportes' },
};

// El panel recuerda su propio campus: elegir uno aquí no cambia el de la app del estudiante
usarClaveSede('sede-panel');

/** Selector de campus (arriba, en todas las pantallas): al cambiarlo se recarga el panel con ese campus. */
async function iniciarSelectorCampus() {
  const selector = document.getElementById('campus-panel');
  const [sedes, actual] = await Promise.all([cargarSedes(), sedeElegida()]);
  selector.replaceChildren(...sedes.map((sede) => new Option(sede.nombre, sede.id, false, sede.id === actual.id)));
  selector.addEventListener('change', () => {
    elegirSede(selector.value);
    location.reload();
  });
}

const usuario = usuarioActual('panel');
if (!usuario || usuario.rol !== 'administrador') {
  location.replace('index.html');
} else {
  llenar(document, { 'usuario-nombre': usuario.nombre });

  /** Alertas: puntos inactivos y con batería baja. */
  const actualizarAlertas = async () => {
    const { mapa } = await cargarCampus();
    const cuenta = contarPuntos(mapa);
    llenar(document, { alertas: String(cuenta.inactivo + cuenta.bateria) });
  };
  actualizarAlertas();
  document.addEventListener('campus-cambiado', actualizarAlertas);

  // Cierre de sesión tras 30 minutos sin actividad
  vigilarInactividad(document.getElementById('dialogo-inactividad'));
  iniciarSelectorCampus();
  iniciarCampos();
  iniciarInterruptores();
  document.addEventListener('click', (evento) => {
    if (!evento.target.closest('[data-accion="cerrar-sesion"]')) return;
    cerrarSesion('panel');
    olvidarActividad();
    location.href = 'index.html';
  });

  iniciarRouter({
    vistas: VISTAS,
    vistaInicial: 'resumen',
    esRegistrado: true,
    acceso: 'index.html',
    nombreApp: 'Panel InclusiveSight',
    rutaEstilo,
    rutaModulo,
  });
}
