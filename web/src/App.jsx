import { useEffect, useRef, useState } from "react";
import LocalAssessment, { isBusy } from "./LocalAssessment.jsx";

import { parseReportJson, reportFilename, serializeReportJson } from "../js/report.js";
import { getRiskLabel, normalizeRisk } from "../js/risk.js";
import { buildRemediationPlan } from "../js/remediation.js";
import { buildFindingDetails } from "../js/finding.js";
import demoJson from "./data/demo-report.json?raw";
import "./App.css";

/**
 * @param {{value?: string, summary?: boolean}} props - Report risk and context.
 * @returns {import("react").ReactElement} Localized risk badge.
 */
function RiskBadge({ value, summary = false }) {
  const modifier = normalizeRisk(value).toLowerCase();
  return (
    <span className={`report-viewer__risk-badge report-viewer__risk-badge--${modifier}`}>
      {summary && "Riesgo: "}{getRiskLabel(value)}
    </span>
  );
}

/**
 * @param {{alerts: Array<{risk?: string, recommendation?: string}>}} props - Report alerts.
 * @returns {import("react").ReactElement} Prioritized actions linked to findings.
 */
function RemediationPlan({ alerts }) {
  const groups = buildRemediationPlan(alerts);
  return (
    <section className="report-viewer__plan" aria-labelledby="plan-title">
      <h3 className="report-viewer__section-title" id="plan-title">
        Plan de remediación
      </h3>
      {groups.length === 0 && (
        <p className="report-viewer__muted">
          Este reporte no incluye recomendaciones de remediación.
        </p>
      )}
      {groups.map(({ risk, actions }) => (
        <div key={risk}>
          <h4>
            {risk === "UNKNOWN" ? "Revisión pendiente" : <RiskBadge value={risk} />}
          </h4>
          <ul className="report-viewer__alert-list">
            {actions.map(({ finding, text }) => (
              <li key={finding}>
                {text}
                <a href={`#finding-${finding}`}>Ver hallazgo #{finding}</a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/**
 * @param {{alert: import("../js/finding.js").Finding, findingNumber: number}} props
 * @returns {import("react").ReactElement} Finding targeted by the remediation plan.
 */
function FindingCard({ alert, findingNumber }) {
  const details = buildFindingDetails(alert);
  return (
    <li className="report-viewer__alert" id={`finding-${findingNumber}`} tabIndex={-1}>
      <div className="report-viewer__alert-heading">
        <h4 className="report-viewer__alert-title">Hallazgo #{findingNumber}</h4>
        <RiskBadge value={alert.risk} />
      </div>
      <dl className="report-viewer__details">
        <dt>Qué encontramos</dt>
        <dd>
          <p>Puerto: {details.port} · Servicio asociado: {details.service}</p>
          {details.isReportText && <strong>Texto del reporte: </strong>}
          {details.observation}
        </dd>
        <dt>Qué significa</dt>
        <dd>
          {details.impact}
          <p><strong>Falta confirmar:</strong> {details.uncertainty}</p>
        </dd>
        <dt>Qué podés hacer</dt>
        <dd>{details.recommendation}</dd>
      </dl>
    </li>
  );
}

const statistics = [
  { key: "total_scanned", label: "Puertos revisados" },
  { key: "open_count", label: "Abiertos" },
  { key: "closed_count", label: "Cerrados" },
  { key: "filtered_count", label: "Filtrados" },
  { key: "error_count", label: "Errores" },
];

/**
 * Format a report timestamp for display in the user's locale.
 *
 * @param {string | undefined} value - ISO timestamp from the report metadata.
 * @returns {string} Localized timestamp or a fallback label.
 * @example
 * formatTimestamp("2026-04-01T13:18:54.815201");
 */
function formatTimestamp(value) {
  if (!value) {
    return "Fecha no disponible";
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("es", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

/**
 * Render the report picker, scan summary, and security alerts.
 *
 * @returns {import("react").ReactElement} The report viewer interface.
 * @remarks This root component does not receive props; its view is driven by
 * local React state.
 * @example
 * <App />
 */
function App() {
  const [report, setReport] = useState(null);
  const [filename, setFilename] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [job, setJob] = useState({ state: "idle" });
  const reportHeading = useRef(null);
  const locked = isLoading || isBusy(job.state);

  useEffect(() => {
    if (report) reportHeading.current?.focus();
  }, [report]);

  /** Clear the previous source before starting a local assessment. */
  function clearReport() {
    setReport(null);
    setFilename("");
    setError("");
  }

  /** Load the bundled example through the same validator as uploaded files. */
  function handleDemo() {
    setJob({ state: "idle" });
    setFilename("");
    setError("");
    try {
      setReport(parseReportJson(demoJson));
    } catch {
      setReport(null);
      setError("No se pudo abrir la demostración. Podés cargar un reporte JSON.");
    }
  }

  /**
   * Read the selected file and update the view from validated React state.
   *
   * @param {import("react").ChangeEvent<HTMLInputElement>} event - File input event.
   * @returns {Promise<void>} Resolves after the file has been read and handled.
   * @example
   * <input type="file" onChange={handleFileChange} />
   */
  async function handleFileChange(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    setJob({ state: "idle" });
    setReport(null);
    setFilename(file.name);
    setError("");
    setIsLoading(true);

    try {
      setReport(parseReportJson(await file.text()));
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "No se pudo leer el reporte.",
      );
    } finally {
      setIsLoading(false);
      input.value = "";
    }
  }

  /** Download the current report locally and release the temporary URL. */
  function handleDownloadReport() {
    try {
      const blob = new Blob([serializeReportJson(report)], {
        type: "application/json;charset=utf-8",
      });
      const link = document.createElement("a");
      link.download = reportFilename(report.scan_metadata, filename);
      link.href = URL.createObjectURL(blob);
      try {
        link.click();
        setError("");
      } finally {
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }
    } catch {
      setError("No se pudo preparar la descarga. Volvé a cargar el reporte.");
    }
  }

  const alertCount = report?.security_analysis.alerts.length ?? 0;

  return (
    <main className="report-viewer">
      <header className="report-viewer__header">
        <p className="report-viewer__eyebrow">PORTSCANNER PRO</p>
        <h1 className="report-viewer__title">Seguridad de tu equipo</h1>
        <p className="report-viewer__intro">
          Descubrí qué servicios están disponibles y qué conviene revisar primero.
        </p>
      </header>

      <LocalAssessment job={job} setJob={setJob} onStart={clearReport}
        onReport={setReport} disabled={isLoading} />

      <section
        className="report-viewer__upload"
        aria-labelledby="upload-title"
      >
        <div className="report-viewer__upload-copy">
          <h2 className="report-viewer__section-title" id="upload-title">
            ¿Ya tenés un reporte?
          </h2>
          <p className="report-viewer__muted">
            El archivo se procesa localmente en tu navegador.
          </p>
        </div>
        <label className="report-viewer__file-picker">
          <span className="report-viewer__file-picker-label">
            {isLoading ? "Leyendo reporte…" : "Abrir reporte JSON"}
          </span>
          <input
            className="report-viewer__file-input"
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            disabled={locked}
          />
        </label>
        {filename && (
          <p className="report-viewer__filename">{filename}</p>
        )}
      </section>

      {error && (
        <p
          className="report-viewer__message report-viewer__message--error"
          role="alert"
        >
          {error}
        </p>
      )}

      {report && (
        <section className="report-viewer__report" aria-live="polite">
          <div className="report-viewer__report-heading">
            <div>
              <p className="report-viewer__eyebrow">
                {report.scan_metadata.is_demo === true
                  ? "Modo Demostración — Datos Sintéticos"
                  : "RESUMEN DEL ESCANEO"}
              </p>
              <h2 className="report-viewer__target" tabIndex={-1} ref={reportHeading}>
                {report.scan_metadata.target_ip}
              </h2>
              <p className="report-viewer__timestamp report-viewer__muted">
                {report.scan_metadata.is_demo === true ? "Fecha simulada" : "Fecha del escaneo"}:{" "}
                {formatTimestamp(report.scan_metadata.scan_timestamp)}
              </p>
              <button
                type="button"
                className="report-viewer__download"
                onClick={handleDownloadReport}
              >
                Descargar reporte JSON
              </button>
            </div>
            <RiskBadge value={report.security_analysis.risk_level} summary />
          </div>

          <div className="report-viewer__stats">
            {statistics.map(({ key, label }) => (
              <article className="report-viewer__stat" key={key}>
                <p className="report-viewer__stat-label">{label}</p>
                <strong className="report-viewer__stat-value">
                  {key === "error_count"
                    ? report.statistics[key] ?? 0
                    : report.statistics[key]}
                </strong>
              </article>
            ))}
          </div>

          <RemediationPlan alerts={report.security_analysis.alerts} />

          <section
            className="report-viewer__alerts"
            aria-labelledby="alerts-title"
          >
            <div className="report-viewer__alerts-heading">
              <h3
                className="report-viewer__section-title"
                id="alerts-title"
              >
                Alertas de seguridad
              </h3>
              <span className="report-viewer__alert-count">{alertCount}</span>
            </div>
            {alertCount === 0 ? (
              <p className="report-viewer__muted">
                No hay alertas en este reporte.
              </p>
            ) : (
              <ul className="report-viewer__alert-list">
                {report.security_analysis.alerts.map((alert, index) => (
                  <FindingCard
                    key={`${alert.port ?? "alerta"}-${index}`}
                    alert={alert}
                    findingNumber={index + 1}
                  />
                ))}
              </ul>
            )}
          </section>
        </section>
      )}
      <footer className="report-viewer__footer">
        <button type="button" className="report-viewer__demo" disabled={locked} onClick={handleDemo}>
          Ver reporte de ejemplo
        </button>
        {" · "}Datos sintéticos, sin analizar tu equipo
      </footer>
    </main>
  );
}

export default App;
