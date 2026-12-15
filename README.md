# PortScanner Pro

**A local TCP assessment and report viewer for beginners.** Find out which services
accept connections from your own computer, review what the evidence means and
follow prioritized recommendations. The React interface is in Spanish. Python
does the local checks; opening a report or the synthetic demo needs no backend.

**[Study guide in Spanish](GUIA_ARQUITECTURA_Y_ESTUDIO.md)** ·
[Printable PDF](GUIA_ARQUITECTURA_Y_ESTUDIO.pdf) ·
[Acceptance and verification notes](PROJECT_CONTEXT.md) · [Changes](CHANGELOG.md)

## Try the viewer

From the repository root, use a recent browser and Node.js with npm.
Verified on Windows with Python 3.13.3, Node.js 22.16.0 and npm 10.9.2.
The installed Vite 7 requires Node.js `^20.19.0 || >=22.12.0`.
The Python service uses only the standard library.

### Windows quick start

With Python and Node.js on PATH, run `npm.cmd --prefix web ci` from the
repository root once after checkout or when the lockfile changes. Then
double-click [iniciar.bat](iniciar.bat) or run `.\iniciar.bat` in PowerShell.
The launcher starts Python and Vite in the background, waits for both services
and opens <http://127.0.0.1:5173>. It does not start an assessment.
Use `.\iniciar.bat --no-browser` to open the URL yourself.

Keep the launcher open. Download any report you want to keep, then press
**Enter in the launcher** to request cancellation of active checks and stop
both services. Closing the launcher window directly stops its process tree
without waiting for cancellation. Closing the browser tab alone does not stop
the services. If port 8765 or 5173 is busy, the launcher exits without
stopping the existing process. Use the manual steps below **instead of**
the launcher if you prefer separate terminals or only need the viewer.

### Manual startup

**Terminal 1 — React (PowerShell):**

```powershell
cd web
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Install dependencies once per checkout or lockfile change. Outside PowerShell,
`npm` works in place of `npm.cmd`. Open <http://127.0.0.1:5173>.
For a quick portfolio walkthrough, choose **Ver reporte de ejemplo** at the
bottom. Follow **Ver hallazgo #2**, read the evidence and download the JSON.
Reopen it with **Abrir reporte JSON**: the synthetic label and simulated date
remain. No TCP assessment is started by these actions.

## Guía rápida para principiantes

1. En la carpeta del proyecto, ejecutá `iniciar.bat`. Si el visor ya está
   abierto, también podés iniciar el servicio desde una terminal con
   `python -m portscanner.local_server`.
2. Dejá abierta la ventana del servicio mientras usás la app y durante el
   análisis. No la cierres para que funcione bien.
3. Si el servicio se acaba de iniciar, pulsá **Volver a conectar**; si no,
   elegí **Analizar el equipo a fondo** o **Análisis rápido del equipo**.

El análisis a fondo revisa 65.535 puertos y puede tardar. Podés cancelarlo en
cualquier momento con **Cancelar análisis**. La revisión es local y no mide si
el equipo está expuesto desde Internet.

## Run a local assessment

**Terminal 2 — Python, from the repository root (not web):**

```powershell
python -m portscanner.local_server
```

Keep both terminals open. The API listens on `127.0.0.1:8765`.
Use either analysis only on your own authorized machine. **Analizar el equipo
a fondo** checks TCP ports 1–65535 on IPv4 loopback and may take a long time
on Windows. **Análisis rápido del equipo** checks a fixed, curated list of 92
common TCP ports, reducing the checks by more than 70% while giving up
exhaustive coverage.

1. Watch completed checks, total and percentage. **Cancelar análisis** stops
   new work; active checks finish before the state becomes cancelled.
2. On completion the viewer automatically retrieves the report. Review counts,
   the action plan and linked findings. Only a completed run publishes a report.
3. Choose **Descargar reporte JSON** before starting another analysis. The
   service keeps the current result in memory; it is not a report archive.
4. If disconnected, verify the Python terminal and use **Volver a conectar**.
   Check the browser URL: only HTTP origins on `localhost` or `127.0.0.1` at
   ports 5173 and 4173 are allowed. A different Vite port will not work.

Cancel active work before stopping both terminals with Ctrl+C. Closing a browser
tab is not a cancellation request. The separate CLI remains available via
`python main.py --help`; its default output goes to `reports/`. The fixed
target restriction applies to the web service, not the general CLI.

## Architecture

```mermaid
flowchart LR
  UI["App.jsx + LocalAssessment.jsx"] --> Client["assessment.js"]
  Client -->|HTTP| API["local_server.py"]
  API --> Job["LocalAssessment"]
  Job --> Engine["PortScanner"]
  Engine -->|Results| Job
  Rules["config.json"] --> Job
  Job --> Reporter["SecurityReporter"]
  Reporter -->|Report in memory| Job
  Job -->|Status or final report| API
  API -->|JSON| Client
  Client --> Check["report.js"]
  File["Demo or imported JSON"] --> Check
  Check --> UI
  UI --> View["Risk, findings and action plan"]
  UI --> Download["JSON download"]
```

| Path | Responsibility |
| --- | --- |
| [web/src/](web/src/) | React components, styles and [synthetic demo](web/src/data/demo-report.json) |
| [web/js/](web/js/) | HTTP client, validation, risk labels, finding details, prioritization and Node tests |
| [portscanner/](portscanner/) | HTTP boundary, background controller, TCP engine, reporting and CLI |
| [main.py](main.py) | Terminal entry point, independent of the HTTP service |
| [tests/](tests/) | Python unit and controlled loopback tests |
| [reports/](reports/) | Local CLI output; only two historical loopback examples are versioned |

The service exposes POST `/api/assessment/start` and `/cancel`, plus GET
`/status` and `/report` under the same prefix. Only one job can run per
controller. The client polls progress separately from the report. The server
checks the host, origin, method and viewer header, and rejects target or range
overrides. CORS is a browser control, **not authentication against local software**.
Never expose the API through a public proxy. Use synthetic data for public demos.

## Reading the results

- [config.json](portscanner/config.json) supplies port-based alert rules.
  The CLI uses `scan_settings` defaults; changing them does not change the
  GUI's fixed range. Rules associate names with ports, not verified software.
- A local connection is **not proof of Internet exposure or a vulnerability**.
  A timeout is inconclusive. LOW or no matching alert is not a clean bill of
  health. The local API itself may appear among listening services.
- Cards distinguish observation, potential impact, uncertainty and action.
  Python still produces legacy `message` and `recommendation` values, often in
  English. The viewer labels source text and adds display-only explanations
  when optional details are absent. It does not translate imported prose.
- The plan uses only nonblank recommendations. HIGH/ALTO, MEDIUM/MEDIO and
  LOW/BAJO are grouped in that order; other levels go to pending review.
  Links retain the original finding numbers. Download preserves field values,
  alert order and `scan_metadata.scan_timestamp`, not necessarily whitespace.
- Only `is_demo: true` selects **Fecha simulada**. Python records local time
  when generating a real report. Reopening a file does not rerun the assessment.

## Verification

From the repository root after installing frontend dependencies:

```powershell
python -m unittest discover -s tests
cd web
npm.cmd test
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

The last command is optional; open <http://127.0.0.1:4173> for the production
preview. Python tests include temporary loopback sockets. The automated suites
do not perform a full-range pass or replace the browser walkthrough.

## Limits and next steps

The browser integration was demonstrated on three temporary local ports, with
in-memory test rules. A Windows refusal took about two seconds in a controlled
check. Full-range duration and resource use remain unmeasured. Next priorities
are measuring that workload, enriching Python-generated explanations and
adding persistent browser regression tests. There is no CVE confirmation,
service version detection or automatic remediation.

**Author:** María Fernanda Quesada Vega
