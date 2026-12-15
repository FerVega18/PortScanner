# PortScanner Pro | Guía de arquitectura y estudio

**Autora del proyecto:** María Fernanda Quesada Vega · **Corte técnico:** 15 de diciembre de 2026 · **Base:** `0fb62f6`

[Versión en PDF](GUIA_ARQUITECTURA_Y_ESTUDIO.pdf) · [Instalación](README.md) · [Evidencia y límites](PROJECT_CONTEXT.md)

## 1. El problema que resuelve

Una persona ve «puerto abierto» y se pregunta: **¿qué está funcionando en mi computadora, qué significa y qué debería revisar primero?** PortScanner Pro separa esas preguntas. Python recoge observaciones y aplica reglas; JavaScript comprueba la estructura del reporte; React presenta las evidencias, sus límites y un plan de revisión. También podés estudiar un ejemplo sin realizar ninguna comprobación real.

Un puerto TCP es un punto de conexión numerado. Pensá en el número de una oficina: ayuda a ubicarla, pero no prueba quién trabaja ahí. Que alguien conteste desde el pasillo tampoco significa que la oficina sea accesible desde la calle.

- **Alcance:** la aplicación local comprueba los puertos TCP del 1 al 65535 de `127.0.0.1`, la dirección IPv4 que vuelve a la misma computadora. No prueba UDP, otras interfaces ni accesibilidad desde Internet.
- **Uso defensivo:** utilizá solo equipos propios o entornos explícitamente autorizados. El servicio gráfico no recibe un destino configurable. La terminal es una ruta independiente y no tiene esa misma restricción.
- **Privacidad:** usá datos sintéticos para una muestra pública. No publiques el servidor ni reportes privados. La descarga puede contener direcciones, servicios y horarios.
- **Alcance de la conclusión:** no se identifican versiones, no se verifican CVE ni se corrige automáticamente la configuración del equipo.

**Ruta de lectura.** Para una primera revisión, seguí el diagrama y el ejemplo de la sección 7. Para estudiar el código, compará las secciones 3 a 6 con los archivos enlazados. La sección 8 distingue las comprobaciones realizadas de lo que falta medir.

## 2. Mapa de llamadas y datos

Leé las flechas como llamadas o transferencias de información, según el texto de cada una. Los cilindros son datos: **un JSON se lee o se escribe, no ejecuta instrucciones**. El botón solo funciona con el servicio local iniciado; la demo y la importación no lo requieren.

```mermaid
flowchart TD
  subgraph UI["Navegador: web/src y web/js"]
    HTML["index.html"] --> Main["main.jsx: createRoot"]
    Main --> App["App.jsx: App"]
    CSS["App.css"] -->|Estilos| App
    App --> Panel["LocalAssessment.jsx: Analizar este equipo"]
    Panel -->|Inicio, avance, cancelación o reporte| Client["assessment.js"]
    Demo[("demo-report.json")] -->|handleDemo| Validate["report.js: parseReportJson"]
    File[("JSON anterior")] -->|handleFileChange| Validate
    Client -->|Reporte final| Validate
    Validate -->|Datos válidos| State["App.jsx: setReport"]
    Validate -->|Datos inválidos| Error["Mensaje de error"]
    State --> Summary["Resumen y estadísticas"]
    State --> Card["FindingCard"]
    Card --> Details["finding.js: buildFindingDetails"]
    State --> Plan["RemediationPlan"]
    Plan --> Groups["remediation.js: buildRemediationPlan"]
    Groups --> Risk["risk.js: normalizeRisk y getRiskLabel"]
    Card --> Badge["RiskBadge"]
    Summary --> Badge
    Badge --> Risk
    Plan -->|Enlace al número original| Card
    State --> Save["report.js: serializeReportJson y reportFilename"]
    Save --> Copy[("Descarga JSON")]
  end
  subgraph Service["Python: portscanner"]
    Server["local_server.py: LocalServer"] --> Handler["AssessmentHandler"]
    Handler -->|start, status, cancel| Job["local_assessment.py: LocalAssessment"]
    Job -->|_run| Local["PortScanner.scan_loopback"]
    Local --> Engine["scanner.py: PortScanner.scan_port"]
    Engine -->|Resultados y get_summary| Job
    Rules[("config.json")] -->|Reglas| Job
    Job -->|Si termina| Reporter["reporter.py: SecurityReporter.generate_report"]
    Reporter -->|Reporte en memoria| Job
    Job -->|Instantánea del estado| Handler
  end
  Client -->|HTTP local| Server
  Handler -->|JSON de progreso o reporte| Client
  Client -->|Contadores y estado| Panel
  Panel -->|onReport con resultado validado| State
```

El recorrido de terminal comparte clases con el servicio, pero **no pasa por React ni llama al servidor HTTP**.

```mermaid
flowchart LR
  Entry["main.py"] --> CLI["cli.py: main"]
  Config[("config.json")] -->|load_config| CLI
  CLI --> Scan["PortScanner.scan_ports"]
  Scan --> Check["scan_port"]
  Check -->|Resultados| CLI
  CLI -->|get_summary y resultados| Rep["SecurityReporter.generate_report"]
  Rep --> Show["display_alerts"]
  Rep --> Disk["save_json_report"]
  Disk --> Files[("reports/*.json")]
  Files -->|Importación opcional| Viewer["Abrir reporte JSON"]
```

## 3. El clic, paso a paso

1. **Abrir la aplicación.** [index.html](web/index.html) ofrece el contenedor `root`. [main.jsx](web/src/main.jsx) monta el árbol de componentes con React. [App.css](web/src/App.css) define la jerarquía de las acciones, los estilos de foco y el diseño adaptable.
2. **Elegir una fuente.** [App.jsx](web/src/App.jsx) guarda por separado el trabajo en curso (`job`) y los datos del reporte (`report`). Es la diferencia entre el número de turno y el informe terminado. La importación y la demo se deshabilitan durante una evaluación activa.
3. **Iniciar o retomar.** [LocalAssessment.jsx](web/src/LocalAssessment.jsx) limpia la vista anterior y consulta el estado. Si ya hay una evaluación activa, la retoma. De lo contrario, un inicio normal solicita una nueva. «Volver a conectar» consulta el estado sin iniciar otra por sorpresa.
4. **Seguir el trabajo.** [assessment.js](web/js/assessment.js) usa `request()` para enviar solicitudes y `progress()` para validar estados y contadores. El componente programa una lectura después de cada respuesta mientras se trabaja. Al cambiar el estado, limpia el temporizador e ignora respuestas tardías.
5. **Publicar el resultado.** Solo `completed` habilita `getAssessmentReport()`. El cliente valida el esquema, el destino local, la fecha y que no sea una demo. El componente invoca `onReport`, que es el actualizador `setReport` de App. El encabezado del resultado recibe el foco.
6. **Leer o descargar.** Las tres fuentes llegan al mismo visor. No existe una segunda versión del plan para los análisis reales. Tampoco se genera un archivo en disco desde el servidor: el usuario elige cuándo descargar la copia.

### Conversación HTTP

Una API es el acuerdo entre quien pide un trabajo y quien lo realiza. En una biblioteca, consultar el estado de un préstamo no equivale a reservar un libro. De forma parecida, GET consulta y POST solicita una acción.

| Función del cliente | Método y ruta | Resultado |
| --- | --- | --- |
| `startAssessment()` | POST `/api/assessment/start` | Acepta el inicio y devuelve una instantánea, sin esperar el reporte. |
| `getAssessmentStatus()` | GET `/api/assessment/status` | Devuelve `state`, `completed` y `total`, sin el reporte. |
| `cancelAssessment()` | POST `/api/assessment/cancel` | Pide detener el trabajo. La transición puede tardar. |
| `getAssessmentReport()` | GET `/api/assessment/report` | Devuelve el reporte terminado o un conflicto si no está listo. |

Un **202** significa «solicitud aceptada», no «análisis terminado». **200** indica una consulta satisfactoria, **403** una solicitud no permitida y **409** una acción incompatible con el estado. Un fallo de conexión no demuestra que Python se haya detenido.

## 4. Python: quién se encarga de cada tarea

Una **clase** es el plano de una herramienta; el **objeto** es un ejemplar concreto. Un **método** es una operación del objeto. En Python, un nombre que empieza por un guion bajo señala uso interno por convención.

| Archivo o clase | Qué recibe y qué devuelve | Ejemplo cotidiano |
| --- | --- | --- |
| [local_server.py](portscanner/local_server.py) · `LocalServer` | Hereda de `HTTPServer`, escucha en la dirección local y conserva un controlador compartido. `main()` inicia el servicio y solicita cancelar al salir. | Una recepción con un único registro de turnos. |
| [local_server.py](portscanner/local_server.py) · `AssessmentHandler` | Hereda de `BaseHTTPRequestHandler`. GET, POST y OPTIONS pasan por `_handle()`; `_reply()` entrega una respuesta sin caché. | Quien revisa el pedido antes de pasarlo al encargado. |
| [local_assessment.py](portscanner/local_assessment.py) · `LocalAssessment` | `start()` inicia el trabajo en segundo plano; `status()` toma una instantánea; `cancel()` envía una señal. `_run()` reúne resultados y publica el informe si corresponde. | El panel de una lavadora muestra progreso sin hacer el trabajo del motor. |
| [scanner.py](portscanner/scanner.py) · `PortScanner` | `scan_port()` registra un resultado; `scan_loopback()` entrega resultados locales por lotes acotados y `scan_ports()` atiende la terminal. `get_summary()` agrega conteos e incluye `get_open_ports()`. | Un técnico registra mediciones sin redactar el dictamen. |
| [reporter.py](portscanner/reporter.py) · `SecurityReporter` | `generate_report()` incorpora fecha, estadísticas, detalles abiertos y análisis. `_analyze_security_risks()` consulta reglas; `_get_recommendation()` aporta consejos y `_calculate_risk_level()` resume la prioridad. | Un profesional organiza mediciones en un informe. |
| [config.json](portscanner/config.json) | `dangerous_ports` relaciona puerto, servicio asociado, nivel y mensaje. `scan_settings` aporta valores predeterminados a la terminal, no cambia el alcance de la interfaz. | Un reglamento consultado por el programa. |
| [main.py](main.py) y [cli.py](portscanner/cli.py) | El primero llama a `cli.main()`. La CLI lee argumentos y configuración, valida entradas, coordina el escáner y usa `display_alerts()` y `save_json_report()`. | Otra ventanilla para el mismo taller. |
| [__init__.py](portscanner/__init__.py) | Identifica el paquete de Python. Importarlo no inicia una evaluación. | La etiqueta de una carpeta. |

### Cómo interpretar las estadísticas

`open` significa conexión aceptada; `closed`, rechazo explícito. `filtered` es el nombre que usa el proyecto cuando vence la espera: **no prueba que exista un filtro**. `error` registra un fallo, no un puerto cerrado. La suma de los cuatro conteos debe coincidir con el total revisado en un reporte completo actual.

## 5. Decisiones de ingeniería y seguridad

### Una máquina de estados

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> running: iniciar
    running --> completed: resultados completos
    running --> cancelling: pedir cancelación
    cancelling --> cancelled: termina el trabajo activo
    running --> failed: error inesperado
    cancelling --> failed: error inesperado
    completed --> running: nuevo ciclo
    cancelled --> running: reintentar
    failed --> running: reintentar
```

- **Dos capas de estado.** Python distingue espera, ejecución, cancelación en curso, cancelación terminada, éxito y fallo. React añade `starting`, `stopping`, `ready` y `disconnected` para explicar la conexión y la presentación del resultado. `completed` en Python aún exige recuperar y validar el JSON antes de mostrarlo.
- **Un trabajo por controlador.** Un bloqueo protege los cambios de estado. El hilo de fondo deja al servidor atender consultas. El escáner local limita el trabajo pendiente en lugar de poner todo el rango en cola de una vez.
- **Cancelación cooperativa.** Como al cerrar una tienda, se deja de admitir trabajo nuevo y se termina lo que ya estaba en curso. El contador puede llegar al 100 % y el estado ser `cancelled`. El porcentaje no decide si hay reporte.
- **Separación entre datos y presentación.** El servidor no transmite el informe completo con cada consulta. En pantalla, las etiquetas y los textos alternativos se calculan sin escribir en el reporte original.

### Aislamiento del servicio

El servidor escucha en `127.0.0.1:8765`. Solo acepta los orígenes HTTP locales `localhost` y `127.0.0.1` en los puertos 5173 y 4173. Verifica Host, Origin, ruta, método y el encabezado del visor; no admite parámetros para cambiar el destino ni el rango. El navegador puede consultar permisos primero mediante OPTIONS.

**CORS** determina qué orígenes pueden leer la respuesta desde un navegador. La validación del servidor también rechaza solicitudes no permitidas antes de actuar. Esto **no autentica a los programas locales**. No se debe exponer la API públicamente.

## 6. JavaScript, React y JSON: la misma evidencia en tres vistas

| Archivo | Responsabilidad y ejemplo |
| --- | --- |
| [report.js](web/js/report.js) | Es la recepción. `parseReportJson()` interpreta el texto y verifica metadatos, estadísticas y alertas. `serializeReportJson()` prepara la copia y `reportFilename()` sugiere el nombre. Se conservan valores y orden, no necesariamente los espacios originales. |
| [risk.js](web/js/risk.js) | Es un diccionario. `normalizeRisk()` unifica HIGH/ALTO, MEDIUM/MEDIO y LOW/BAJO. `getRiskLabel()` produce Alto, Medio o Bajo. Otros valores se muestran como «Sin clasificar». |
| [finding.js](web/js/finding.js) | Es un adaptador. `buildFindingDetails()` prefiere `observation`; si falta, presenta `message` como «Texto del reporte». Completa los huecos visualmente sin crear evidencia nueva. |
| [remediation.js](web/js/remediation.js) | Es una agenda. `buildRemediationPlan()` omite recomendaciones vacías, conserva el número original y agrupa por prioridad. El orden entre iguales se mantiene; lo desconocido queda en «Revisión pendiente». |
| [LocalAssessment.jsx](web/src/LocalAssessment.jsx) | Es el tablero. Traduce estados, muestra el porcentaje entero y ofrece cancelar. `useEffect` programa consultas y evita aplicar respuestas obsoletas. |
| [App.jsx](web/src/App.jsx) | Coordina la pantalla. `RiskBadge` presenta niveles, `FindingCard` explica cada hallazgo y `RemediationPlan` enlaza acciones con tarjetas. `formatTimestamp()` cambia la presentación, no la fecha almacenada. |
| [demo-report.json](web/src/data/demo-report.json) | Es un caso de estudio ya escrito. `handleDemo()` lo abre sin llamar a Python. `scan_metadata.is_demo: true` mantiene «Fecha simulada» después de descargarlo y volverlo a abrir. |

### Anatomía del reporte

| Sección | Pregunta que responde |
| --- | --- |
| `scan_metadata` | ¿Qué equipo figura en el reporte y cuándo se generó? Python usa la hora local al construirlo. |
| `statistics` | ¿Cuántas comprobaciones terminaron en cada estado? |
| `open_ports_details` | ¿Qué resultados abiertos se registraron, incluso si no coinciden con una regla? |
| `security_analysis` | ¿Qué nivel general, alertas y recomendaciones contiene el informe? |

## 7. Caso práctico: de la demo a una tarjeta

Seleccioná **Ver reporte de ejemplo**. La demo incluye tres comprobaciones ficticias, dos abiertas y una cerrada. Este fragmento abreviado corresponde a la primera alerta; por sí solo no es un reporte importable:

```json
{
  "port": 23,
  "service": "Telnet",
  "risk": "ALTO",
  "observation": "El puerto 23 figura abierto.",
  "impact": "Si se usa Telnet, las credenciales podrían viajar sin cifrar.",
  "uncertainty": "El número de puerto no confirma que Telnet esté activo."
}
```

1. **Qué encontramos.** La tarjeta identifica el puerto y muestra «Servicio asociado». La etiqueta es una asociación, no una identificación verificada.
2. **Qué significa.** El impacto es condicional. Para evaluar su relevancia falta confirmar el servicio y su configuración. Un puerto abierto por sí solo no demuestra una vulnerabilidad.
3. **Qué podés hacer.** La recomendación del ejemplo propone revisar el acceso remoto y comprobar que exista una alternativa cifrada antes de hacer cambios.
4. **Qué aparece primero.** La acción de riesgo alto precede a la de riesgo medio. Si el segundo hallazgo fuese el más urgente, su enlace seguiría siendo `#finding-2` porque se conserva la posición original.
5. **Qué se conserva.** Descargá el reporte y reabrilo con **Abrir reporte JSON**. La fecha simulada y el orden inicial permanecen. Un archivo antiguo sin los campos educativos seguirá siendo legible. Sin recomendación, no se inventará una acción.

El generador Python todavía entrega mensajes y recomendaciones heredados, a menudo en inglés. La demo enriquecida no implica que las reglas del backend generen esos mismos textos. Una alerta ausente o un nivel LOW tampoco certifican que el equipo sea seguro.

## 8. Cómo demostrar y defender el proyecto

Para una presentación breve, elegí la demo. Para uso local, seguí el [arranque en dos terminales](README.md#try-the-viewer). El servicio se inicia desde la raíz con `python -m portscanner.local_server`. El frontend se prepara con `npm ci` en `web/` y se inicia con `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`. No hay que instalar bibliotecas adicionales de Python.

| Evidencia | Resultado y límite |
| --- | --- |
| [Pruebas Python](tests/) | 30 aprobadas. Incluyen clasificación, reportes, control de estado, HTTP y dos puertos temporales. |
| [Pruebas JavaScript](web/js/) | 27 aprobadas. Cubren reportes, tarjetas compatibles, riesgo, prioridad y cliente HTTP. No sustituyen una prueba visual. |
| Producción | Build de Vite correcto. [package.json](web/package.json) declara comandos y dependencias, [package-lock.json](web/package-lock.json) fija versiones y [vite.config.js](web/vite.config.js) configura React. |
| Recorrido en navegador | Tres puertos temporales: dos abiertos y uno cerrado. Se probaron cancelación, reinicio, reporte automático, enlaces, descarga y reapertura con reglas temporales en memoria. |
| Limitación de rendimiento | En Windows se observó un rechazo en unos 2,04 segundos. El controlador local permite tres segundos de espera. No se midió el recorrido completo de 65 535 puertos. |

Los archivos [app.js](web/js/app.js) y [render.js](web/js/render.js) están vacíos y no forman parte de la interfaz actual. El [contexto](PROJECT_CONTEXT.md) registra criterios de aceptación y el [historial](CHANGELOG.md) distingue cambios todavía no publicados.

### Preguntas de repaso

- **¿Por qué separar el motor del generador?** Para cambiar la interpretación y el formato sin alterar cómo se obtiene una observación.
- **¿Qué ocurre si se pierde la conexión?** React muestra instrucciones; la tarea puede seguir activa. Al reconectar se consulta el estado antes de decidir qué mostrar.
- **¿Por qué el 100 % no basta?** Una cancelación puede coincidir con la última comprobación. Solo el estado completado autoriza recuperar el informe.
- **¿Por qué no ordenar el JSON original?** Cambiaría las referencias y la copia que se descarga. El plan es una vista derivada.
- **¿Qué evidencia falta para hablar de vulnerabilidad?** Identificar el servicio real y comprobar versión, configuración y condiciones de aplicabilidad. El proyecto no realiza esa verificación.

**Para una entrevista:** «Construí una aplicación local que separa observación, interpretación y presentación. El usuario puede cancelar una evaluación, entender qué falta confirmar y volver desde una acción priorizada a su evidencia original. Probé el flujo con un escenario pequeño y documenté qué falta medir».
