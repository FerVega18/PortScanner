# PortScanner Pro | Project context

## Purpose and boundaries

Help a beginner answer three questions: what accepted a local TCP connection,
what does the evidence actually support, and what should be reviewed first?
The primary workflow is a Spanish React UI backed by a Python standard-library
service. Use only personal or explicitly authorized environments. A public
walkthrough should use the synthetic report, never a publicly reachable API
or private machine data.

The web service binds to IPv4 loopback and checks only 127.0.0.1. It does not
accept arbitrary targets or port selection from the UI. The separate CLI has
different capabilities. Neither loopback reachability nor a rule match proves
remote exposure, identifies a running program or confirms a vulnerability.

## December 17, 2026 milestone: evidence and gaps

Implementation baseline: `0fb62f6`. No release number or publication is implied.

| Acceptance criterion | Evidence | Remaining boundary |
| --- | --- | --- |
| Start and follow a local assessment in React | Spanish start, count, progress, cancel, reconnect and error states exercised in a local browser | Python and Vite must first be started separately; no packaged launcher |
| Automatically display, download and reopen a report | Completed jobs use the existing validator and viewer; downloaded data reopened with the original timestamp | One in-memory result, no persistent history; cancelled jobs publish no report |
| Explain observations, impact, uncertainty and actions | Enriched demo and legacy cards show the three educational sections | Python still emits legacy messages and recommendations, often in English; fallback text is not new evidence |
| Present evidence for vulnerability applicability | Associated service labels and caveats distinguish indicators from proof | No CVE lookup, version checks or verified applicability; this criterion is not fully met |
| Prioritize remediation | Existing recommendations grouped by normalized risk, with stable references and pending review | No new actions inferred from absent text; no AI or automatic fixes |

## Runtime contract

- React at `http://127.0.0.1:5173` (development) or port 4173 (preview)
  talks to `http://127.0.0.1:8765`. The same two browser ports on localhost
  are allowed. See the [startup instructions](README.md#try-the-viewer).
- Start checks the current state before requesting a new job. The UI polls
  while running or cancelling. Only completed allows report retrieval.
  A network failure does not imply cancellation. Reconnect queries status.
- LocalAssessment owns the worker, progress and cancellation signal.
  PortScanner checks TCP 1–65535 in bounded batches. SecurityReporter combines
  results with rules from config.json and records local report-generation time.
- JSON import and the synthetic demo work without Python. The viewer preserves
  original fields when exporting. Local downloads can contain sensitive data.

## Verification record

On December 15, 2026, the closing run on Windows passed 30 Python tests
(`python -m unittest discover -s tests`) and 27 Node tests (`npm test` in
`web/`), with zero failures. The Vite 7.3.8 production build (`npm run build`)
succeeded with 36 modules after running outside a restricted environment that
denied access to the Vite configuration. No full-range scan was part of this run.

The controlled browser exercise used the production UI, two temporary listeners
and one non-listening port on loopback. Two temporary rules supplied predictable
priorities without editing config.json. Progress moved from 0/3 to 2/3;
cancellation did not publish a result. A subsequent completed run reported two
open and one closed, loaded both findings and their plan links, and round-tripped
through JSON. With Python stopped, the UI displayed startup guidance and the
synthetic demo remained usable. These are manual integration checks, not a
claim that all 65,535 ports were tested.

A Windows refusal took about 2.04 seconds in one local check. The local controller
uses a three-second timeout; the full run may be slow. Measure elapsed time,
resource use and cancellation latency before making performance claims.

## Follow-up

Retain compatibility with older reports, improve structured explanations at the
Python source, and automate browser-level regression coverage. AI explanations
remain optional. See the [architecture guide](GUIA_ARQUITECTURA_Y_ESTUDIO.md).
