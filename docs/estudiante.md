# InclusiveSight · Aplicación del estudiante y visitante

Rutas guiadas por voz y vibración dentro del campus, para estudiantes ciegos o con baja visión. Tiene dos modos: **registrado** (con cuenta, puede usar todo) y **visitante** (sin cuenta). En el celular, el inicio muestra un aviso «Estás como invitado» con el enlace para iniciar sesión o crear cuenta (en escritorio lo dice el menú lateral). El visitante ve Mis rutas, Avisos y Cuenta, pero al abrirlas el router muestra la vista `sin-cuenta`: un aviso que explica para qué sirve la cuenta, con «Crear cuenta» e «Iniciar sesión». Después de entrar, `auth.html?volver=<sección>` lo devuelve a esa sección. El resto de lo que depende de una cuenta (por ejemplo, «Guardar en favoritos») no aparece.

### Servicios del estudiante (`servicios/`)

| Archivo | Qué hace |
|---|---|
| `voz.js` | Síntesis de voz (respeta modo y velocidad; elige una voz en español, de preferencia de Perú o Latinoamérica) y reconocimiento para la búsqueda por voz |
| `vibracion.js` | Patrones de aviso. `avisar()` los envía como vibración, alarma sonora o ambas, según lo elegido (si no se eligió: vibración donde se puede y alarma donde no). Respeta modo, pulso e intensidad; la alerta de riesgo siempre avisa al máximo. `motivoSinVibracion()` explica por qué un dispositivo no vibra: las computadoras y el iPhone no vibran desde el navegador |
| `alarma.js` | Alarma sonora con la Web Audio API: los mismos patrones como pitidos (tono grave, medio o agudo; la intensidad es el volumen; la alerta de riesgo es una sirena). Se activa con el primer toque de la pantalla, como pide Safari |
| `ubicacion.js` | Ubicación actual y avance por la ruta (simulados) |
| `preferencias.js` | Modo de guía, forma de aviso (vibración, alarma o ambas), tono de la alarma, tipo de pulso, intensidad, detalle, velocidad de la voz (multiplicador) y notificaciones |
| `rutas-guardadas.js` | Favoritos y recientes (últimas 10; el visitante las guarda solo en el dispositivo) |
| `recordatorios.js` | Recordatorios de ruta y aviso a la hora calculada |
| `contacto-emergencia.js` | Contacto de emergencia |
| `registro-uso.js` | Anota de forma anónima rutas iniciadas y completadas, ayudas, desvíos y pérdidas de señal para los reportes del panel (`js/compartido/servicios/uso.js`) |
| `datos-usuario.js` | Guarda cada dato a nombre del usuario, o solo en el dispositivo si es visitante |

## Dónde está cada archivo

Siguiendo la estructura del handbook (carpetas `pages/`, `css/`, `js/` y `assets/`), cada función de la app tiene su HTML en `pages/estudiante/`, su CSS en `css/estudiante/` y su JS en `js/estudiante/funciones/<función>/`:

```
pages/estudiante/
├── index.html               ← inicio 
├── auth.html                ← iniciar sesión, crear cuenta y recuperar contraseña
├── app.html                 ← esqueleto + vistas de uso general
├── ayuda.html               ← ayuda
├── ruta-guiada.html         ← fragmento: vistas ruta, guia y contacto-emergencia
└── registrado.html          ← fragmento: vistas mis-rutas, avisos y cuenta (solo con cuenta)

css/estudiante/              ← acceso, busqueda, ruta-guiada, mis-rutas, avisos, cuenta, sin-cuenta, ajustes y ayuda (.css)

js/estudiante/
├── app.js                   ← arranque y lista de vistas (el router está en js/compartido/nucleo/)
├── servicios/               ← voz, vibración, ubicación, preferencias, rutas guardadas, recordatorios… (tabla de arriba)
└── funciones/
    ├── acceso/              ← acceso.js            (index.html y auth.html)
    ├── busqueda/            ← busqueda.js          (vistas buscar y destino)
    ├── ruta-guiada/         ← ruta-guiada.js y calcular-ruta.js
    ├── mis-rutas/           ← mis-rutas.js
    ├── avisos/              ← avisos.js
    ├── cuenta/              ← cuenta.js
    ├── sin-cuenta/          ← sin-cuenta.js        (aviso para el visitante en mis-rutas, avisos y cuenta)
    ├── ajustes/             ← ajustes.js           (ajustes, campus, modo-guia, intensidad e instrucciones)
    └── ayuda/               ← ayuda.js             (ayuda.html, tutorial y cuadros de ayuda)
```

Lo que usa también el panel está en `css/styles.css` (estilos principales), `js/compartido/` (componentes, cuenta simulada, mapa y router) y `assets/` (logo y datos del campus).

## Varios campus

La app puede mostrar más de un campus. La lista está en `assets/datos/sedes.json`: cada campus tiene su mapa (`.geojson`) y su archivo de categorías, avisos y ubicación simulada (`.json`).

| Campus | Archivos | Qué tiene |
|---|---|---|
| Campus Central (principal) | `campus.geojson`, `campus.json` | Edificios A, B y C del mockup |
| Campus Norte | `campus-norte.geojson`, `campus-norte.json` | Rotonda frente a la entrada principal; pabellones A al H con 3 pisos y 9 aulas cada uno; Aulas Magnas 1 y 2; 5 laboratorios; comedor central y comedor norte; Starbucks; baños en cada pabellón; Pabellón I (biblioteca de 7 pisos) |

- **Código de aula** del Campus Norte: `B-012` = pabellón B, piso 1, aula 2 (el penúltimo dígito es el piso y el último, el número de aula).
- **Biblioteca (Pabellón I):** piso 1, préstamo de computadoras y atención; pisos 2 a 5, salas de lectura (2 Ingeniería y tecnología, 3 Ciencias de la salud, 4 Negocios, economía y derecho, 5 Humanidades, arte y comunicaciones); pisos 6 y 7, cubículos de estudio. Tiene ascensor del piso 1 al 7 y escaleras entre cada piso.
- **Elegir el campus:** «Cambiar campus» en el inicio, o Ajustes → Campus. Se guarda en el dispositivo (con o sin cuenta) y la app se recarga para usar los destinos y el mapa del nuevo campus.
- Los favoritos y recientes se guardan por destino: solo aparecen los del campus elegido, y vuelven al regresar a ese campus.
- El panel del coordinador elige qué campus administra (selector arriba). Lo que guarda de un campus lo usa la app del estudiante cuando está en ese campus.
- El Campus Norte se generó con un script a partir de un plano en metros; para cambiarlo se edita el GeoJSON (por ejemplo en geojson.io) y se vuelve a cargar.

## Vibración o alarma sonora

El iPhone y las computadoras no pueden vibrar desde una página web. Por eso, en **Ajustes → Vibración y alarma** se elige cómo avisar en los giros, la llegada y las alertas:

| Opción | Cuándo usarla |
|---|---|
| Vibración | Celulares Android con Chrome (valor por defecto donde se puede vibrar) |
| Alarma sonora | iPhone y computadoras (valor por defecto donde no se puede vibrar): pitidos con el mismo patrón de la vibración |
| Vibración y alarma | Las dos a la vez |

La alarma se configura con el **tono** (grave 440 Hz, medio 660 Hz o agudo 990 Hz), el **tipo de pulso** (duración de cada pitido) y la **intensidad** (volumen). «Probar aviso» reproduce el patrón elegido antes de guardar. La alerta de escaleras suena como una sirena aunque el modo sea «Solo voz». En iPhone (Safari 16.4 o posterior) la alarma se oye aunque el interruptor de silencio esté activado; en versiones anteriores, no.

## Los HTML

| Archivo | Qué contiene | Quién lo descarga |
|---|---|---|
| `index.html` | Inicio (M1) | Todos |
| `auth.html` | Iniciar sesión, crear cuenta y recuperar contraseña | Todos |
| `app.html` | Esqueleto (enlace de salto, menú, `<main id="vista">`, mensaje de error de carga, región `aria-live`) y las vistas tutorial, buscar, destino, ajustes, modo-guia e instrucciones | Todos |
| `ayuda.html` | Los textos de ayuda de cada pantalla, el tutorial y la práctica de vibración | Todos |
| `ruta-guiada.html` | Fragmento: vistas ruta, guia y contacto-emergencia | Todos |
| `registrado.html` | Fragmento: vistas mis-rutas, avisos y cuenta | Solo registrado |

Los fragmentos no llevan `<!DOCTYPE>`, `<html>` ni `<body>`: son solo `<section>` y `<template>`. El router los carga con `fetch`, los inserta en `<main id="vista">`, los guarda en memoria para no pedirlos otra vez y, si la carga falla, muestra el mensaje `[data-mensaje="error-carga"]` con el botón "Reintentar". Sus rutas internas son relativas a `app.html`.

## Marcas en el HTML

| Marca | Para qué sirve |
|---|---|
| `data-dato="..."` | Texto que llena el JavaScript |
| `data-lista` + `<template data-plantilla>` | Listas: el JavaScript clona la plantilla por cada elemento |
| `data-mensaje="..."` | Mensajes que dependen de un resultado; quedan ocultos hasta que hacen falta |
| `data-accion="..."` | Botones que conecta el JavaScript |
| `data-parte` / `data-estado` | Partes de una vista (segundo segmento del hash) y estados de la guía |
| `data-pantalla-completa` | Vista sin menú (tutorial y guía) |
| `data-barra-movil="oculta"` | En celular no se muestra la barra inferior |
| `data-dispositivo="movil"` / `"escritorio"` | Contenido que solo aparece en uno de los dos |

## Accesibilidad

- `lang="es"` y "Saltar al contenido principal" en todas las páginas.
- Un `h1` por vista y encabezados sin saltos de nivel.
- Todos los campos con `label`. Interruptores con `button role="switch"` y `aria-checked`. Radios en `fieldset` con `legend`.
- Instrucción de la guía y llegada con `aria-live`. Alertas de riesgo con `role="alert"`.
- Botones solo con ícono con `aria-label`. Íconos decorativos con `aria-hidden="true"`.
- El mapa es un complemento: toda su información también está en texto.