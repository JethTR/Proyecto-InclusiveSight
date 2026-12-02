// Vista sin-cuenta: lo que ve el invitado cuando abre Mis rutas, Avisos o Cuenta.
// El router la muestra en lugar de esas secciones sin cambiar el hash (#mis-rutas, #avisos, #cuenta) y le pasa
// en "parte" la sección pedida. Explica qué se gana con una cuenta y ofrece crearla o iniciar sesión;
// después de entrar, auth.html vuelve a esa sección (?volver=).

import { llenar } from '../../../compartido/componentes/plantillas.js';

const SECCIONES = {
  'mis-rutas': {
    titulo: 'Mis rutas',
    icono: 'route',
    texto: 'Con una cuenta puedes guardar tus destinos favoritos, ponerles un nombre y ver el historial de tus rutas en cualquier dispositivo.',
  },
  avisos: {
    titulo: 'Avisos',
    icono: 'notifications',
    texto: 'Con una cuenta recibes avisos de zonas cerradas y cambios en tus rutas habituales, y puedes programar recordatorios para salir a tiempo.',
  },
  cuenta: {
    titulo: 'Cuenta',
    icono: 'person',
    texto: 'Con una cuenta tus favoritos, avisos, recordatorios y ajustes se guardan a tu nombre.',
  },
};

export function mostrar({ parte, seccion }) {
  const pedida = parte.split('/')[0];
  const datos = SECCIONES[pedida] ?? SECCIONES.cuenta;
  llenar(seccion, {
    'sin-cuenta-titulo': datos.titulo,
    'sin-cuenta-icono': datos.icono,
    'sin-cuenta-texto': datos.texto,
  });
  // «Crear cuenta» e «Iniciar sesión» llevan a auth.html y, al terminar, de vuelta a esta sección
  for (const enlace of seccion.querySelectorAll('[data-enlace-acceso]')) {
    enlace.href = `auth.html?volver=${encodeURIComponent(pedida)}#${enlace.dataset.enlaceAcceso}`;
  }
}
