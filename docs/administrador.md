# InclusiveSight · Panel del coordinador

Panel web para que la oficina de inclusión cargue el **mapa del campus (GeoJSON)** y gestione los **puntos de referencia**. Todo lo que se guarda aquí lo usa la app del estudiante: búsqueda, distancias, rutas calculadas con **A\***, alertas de escaleras y mensajes de voz de los puntos.

**Estado:** acceso institucional, Resumen, Puntos de referencia, Mapa del campus y Reportes. Pendiente: zonas de riesgo y cierres temporales (HU-0043 y HU-0044).

## Cómo entrar

Solo entran cuentas con rol `administrador`; una cuenta de estudiante ve "Esta cuenta no está autorizada para el panel". Mientras no haya backend existe una **cuenta de prueba de desarrollo**, que se crea sola al abrir el acceso:

| Correo | Contraseña |
|---|---|
| `coordinacion@universidad.edu.pe` | `Coordinacion2026` |

Está en `js/administrador/funciones/acceso/acceso.js`. Se borrara cuando exista el backend. El panel tiene su propia sesión: entrar aquí no abre sesión en la app del estudiante.

Tras 3 intentos fallidos el acceso se bloquea 15 minutos y el aviso muestra una cuenta regresiva; al terminar se puede volver a intentar.

## Sesión del panel

- **Cerrar sesión:** en escritorio, en el menú lateral; en celular, en la barra de arriba (junto a Alertas).
- **Cierre por inactividad:** tras 30 minutos sin tocar, hacer clic, escribir ni desplazar la pantalla, la sesión se cierra y el acceso muestra «Tu sesión se cerró tras 30 minutos sin actividad». Un minuto antes aparece «¿Sigues ahí?» con «Seguir conectado». La hora de la última actividad se guarda en el navegador: cuenta aunque se cierre la pestaña y vale para todas las pestañas del panel. Está en `js/administrador/servicios/inactividad.js` (`MINUTOS_INACTIVIDAD`). Sin servidor es un control del navegador; con backend lo haría el servidor. La app del estudiante no se cierra por inactividad, para no cortar una ruta guiada.

## Dónde está cada archivo

```
pages/administrador/
├── index.html               ← Acceso institucional
└── panel.html               ← esqueleto + vistas resumen, puntos, mapa y reportes

css/administrador/
├── panel.css                ← estilos que usan varias funciones del panel (tablas, indicadores, estados)
└── acceso, resumen, puntos, mapa y reportes (.css)

js/administrador/
├── app.js                   ← sesión del panel, alertas y router (js/compartido/nucleo/router.js)
├── servicios/
│   ├── estado-puntos.js     ← estado de un punto (activo, inactivo, batería baja)
│   ├── datos-ejemplo.js     ← datos de ejemplo para los reportes
│   ├── inactividad.js       ← cierre de sesión tras 30 minutos sin actividad
│   └── pdf.js               ← genera el PDF de los reportes (sin bibliotecas externas)
└── funciones/
    ├── acceso/              ← acceso.js
    ├── resumen/             ← resumen.js
    ├── puntos/              ← puntos.js
    ├── mapa/                ← mapa.js
    └── reportes/            ← reportes.js (10.1 a 10.4)
```

## Reportes

Panel → Reportes (HU-0045 a HU-0048), igual que las pantallas 10.1 a 10.4 del mockup:

| Pestaña (hash) | Qué muestra |
|---|---|
| Uso (`#reportes`) | Rutas completadas (y cuántas llegaron sin pedir ayuda), estudiantes activos, ayudas pedidas frente al periodo anterior, tiempo medio por ruta, rutas por día, semana o mes, y modo de guía elegido |
| Más usados (`#reportes/mas-usados`) | Top 10 de destinos y de rutas (punto de partida → destino), con recorridos y tasa de llegada |
| Zonas problemáticas (`#reportes/zonas`) | Mapa con la zona de más incidencias, tabla de zonas con desvíos, ayudas y pérdidas de señal (estado Revisar, Sin cobertura o Normal) y candidatas para nuevos puntos |

- **Filtros:** periodo (7 días, 30 días o semestre), edificio y la casilla «Incluir datos de ejemplo». Valen para las tres pestañas y para la exportación.
- **Exportar:** PDF (para presentar o imprimir) o CSV con punto y coma (para Excel en español). Incluye el periodo, los filtros, la fecha de generación, la institución y el campus. Si el periodo no tiene datos, lo avisa y no descarga nada.
- **Accesibilidad:** el gráfico de barras tiene la misma información en una tabla («Ver estos datos en una tabla») y los rankings son tablas.
- **De dónde salen los datos:** la app del estudiante anota cada ruta iniciada y completada, cada pedido de ayuda, cada desvío («Buscar otra ruta») y cada vez que no detectó un punto de referencia (`js/compartido/servicios/uso.js`). Son anónimos: solo un identificador al azar para contar estudiantes distintos. Se guardan por campus en el `localStorage` (`inclusivesight:uso:<campus>`), así que el panel ve lo que se usó **en ese mismo navegador**. Con backend se enviarían al servidor y el panel vería el uso de todos.
- **Datos de ejemplo:** para que los reportes tengan cifras en el sitio publicado, `datos-ejemplo.js` genera seis meses de uso a partir del mapa del campus. Son siempre los mismos para un campus y un día, el panel los indica y la exportación dice si los incluye. Desmarca la casilla para ver solo el uso real.
- **Candidatas para nuevos puntos:** pisos que tienen destinos pero ningún punto de referencia activo, y zonas «Sin cobertura» del periodo.

## Formato del mapa (GeoJSON)

Un `FeatureCollection` con coordenadas `[longitud, latitud]` (WGS84). Cada elemento dice qué es en `properties.tipo`:

| tipo | Geometría | Propiedades | Para qué sirve |
|---|---|---|---|
| `edificio` | Polygon | `id`, `nombre`, `pisos` (ej. `[1, 2, 3]`) | Dibujo del mapa, edificio de los destinos y puntos |
| `pasillo` | LineString | `piso` | Caminos por donde se puede ir: son las aristas del grafo |
| `escalera` | LineString | `desde_piso`, `hasta_piso` | Une dos pisos; el primer punto está en `desde_piso` y el último en `hasta_piso`. Genera la alerta de riesgo |
| `ascensor` | Point | `pisos` | Une los pisos que tengan pasillos (alternativa sin escaleras) |
| `destino` | Point | `id`, `nombre`, `categoria`, `edificio`, `piso`, opcionales `llegada` (texto al llegar) y `punto` (punto de referencia asociado) | Lo que se busca en la app |
| `punto` | Point | `id` (código), `tecnologia` (`BLE` o `NFC`), `edificio`, `piso`, `referencia`, opcionales `mensaje`, `activo`, `bateria` (solo BLE: las etiquetas NFC no tienen batería), `ultima_senal` | Puntos de referencia. Se gestionan en el panel |
| `zona` | Polygon | `id`, `nombre` | Área al aire libre que solo se dibuja (rotonda, plaza, jardín). Para caminar por ella hacen falta pasillos |

Reglas:

- Dos pasillos se unen cuando comparten un vértice, cuando están a menos de 1,5 m o cuando el extremo de uno cae sobre otro (cruce en "T").
- Los destinos, los puntos, los ascensores y los extremos de las escaleras se conectan solos al pasillo más cercano de su piso.
- Las categorías de los destinos (`aulas`, `banos`, `biblioteca`...) están en `assets/datos/campus.json`.
- Al cargar un mapa nuevo, los puntos ya registrados que no vienen en el archivo se conservan.
- El panel revisa el archivo antes de guardarlo y muestra qué elemento tiene qué error.

Ejemplo mínimo:

```json
{
  "type": "FeatureCollection",
  "features": [
    { "type": "Feature", "properties": { "tipo": "edificio", "id": "B", "nombre": "Edificio B", "pisos": [1] },
      "geometry": { "type": "Polygon", "coordinates": [[[-76.9700, -12.1030], [-76.9696, -12.1030], [-76.9696, -12.1025], [-76.9700, -12.1025], [-76.9700, -12.1030]]] } },
    { "type": "Feature", "properties": { "tipo": "pasillo", "piso": 1 },
      "geometry": { "type": "LineString", "coordinates": [[-76.9700, -12.1028], [-76.9696, -12.1028]] } },
    { "type": "Feature", "properties": { "tipo": "destino", "id": "aula-b-101", "nombre": "Aula B-101", "categoria": "aulas", "edificio": "B", "piso": 1 },
      "geometry": { "type": "Point", "coordinates": [-76.9697, -12.10283] } },
    { "type": "Feature", "properties": { "tipo": "punto", "id": "BLE-0023", "tecnologia": "BLE", "edificio": "B", "piso": 1, "referencia": "Entrada B", "activo": true },
      "geometry": { "type": "Point", "coordinates": [-76.96995, -12.10278] } }
  ]
}
```

El mapa de ejemplo completo (edificios A, B y C del mockup) está en `assets/datos/campus.geojson`.

**Varios campus:** la lista de campus está en `assets/datos/sedes.json` (por ahora, Campus Central y Campus Norte; ver [estudiante.md](estudiante.md#varios-campus)). Arriba, en todas las pantallas del panel (celular y escritorio), un selector indica qué campus se administra: Resumen, Puntos de referencia y Mapa del campus son de ese campus. Se recuerda en el navegador por separado del campus que eligió la app del estudiante. Los cambios se guardan por campus en el navegador (`inclusivesight:campus` para el principal, `inclusivesight:campus:<id>` para los demás) y la app del estudiante los usa al estar en ese campus. «Exportar» descarga el archivo de ese campus (por ejemplo `campus-norte.geojson`) para reemplazarlo en `assets/datos/`.

## Cálculo de rutas (A\*)

En `js/compartido/mapa/`, para que lo usen las dos aplicaciones:

- `geojson.js`: formato, validación y proyección a metros.
- `grafo.js`: construye el grafo. Cada vértice de pasillo es un nodo, con su piso; las escaleras y los ascensores unen pisos (3 m por piso, más 10 m de espera en el ascensor).
- `a-estrella.js`: A* con cola de prioridad. La heurística es la distancia en línea recta más la altura de los pisos que faltan; nunca sobreestima, así que la ruta es la más corta. Con `evitarEscaleras` busca la alternativa sin escaleras.
- `dibujar.js`: dibuja el mapa en SVG.

La app del estudiante convierte el camino en pasos (`js/estudiante/funciones/ruta-guiada/calcular-ruta.js`): une los tramos rectos, detecta giros de más de 35°, avisa antes de las escaleras y dice el mensaje de los puntos activos que se pasan.
