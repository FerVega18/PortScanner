import { useEffect } from "react";
import {
  cancelAssessment, getAssessmentReport, getAssessmentStatus, startAssessment,
} from "../js/assessment.js";

const labels = {
  idle: "Análisis local",
  starting: "Conectando con el servicio local…",
  running: "Analizando este equipo…",
  stopping: "Deteniendo el análisis…",
  cancelling: "Deteniendo el análisis…",
  completed: "Preparando el reporte…",
  ready: "Análisis completado",
  cancelled: "Análisis cancelado",
  failed: "El análisis no pudo terminar.",
  disconnected: "No pudimos consultar el servicio local.",
};

/** @param {string} state - Server or transient UI state. */
export function isBusy(state) {
  return ["starting", "running", "stopping", "cancelling", "completed"].includes(state);
}

/**
 * @param {{job: object, setJob: Function, onStart: Function, onReport: Function,
 * disabled: boolean}} props - Shared progress and viewer callbacks.
 * @returns {import("react").ReactElement} Local-only assessment controls.
 */
export default function LocalAssessment({ job, setJob, onStart, onReport, disabled }) {
  const { state, completed, total } = job;
  const busy = isBusy(state);
  const percent = total ? Math.floor(100 * completed / total) : 0;
  const heading = state === "running" && job.profile === "quick"
    ? "Ejecutando análisis rápido…"
    : labels[state];

  // Schedule one read per snapshot. Ignore late replies after a cancel or reset.
  useEffect(() => {
    const finished = state === "completed";
    if (!finished && state !== "running" && state !== "cancelling") return;
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const result = await (finished ? getAssessmentReport() : getAssessmentStatus());
        if (stale) return;
        if (finished) {
          onReport(result);
          setJob({ state: "ready" });
        } else {
          setJob(result);
        }
      } catch (error) {
        if (!stale) setJob({ state: "disconnected", message: error.message });
      }
    }, finished ? 0 : 600);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [job, state, onReport, setJob]);

  /**
   * Connect to the local API, rejoin an active job, or start the selected profile.
   *
   * @param {"quick" | "full"} profile - Fixed scan scope selected by the user.
   * @returns {Promise<void>} Resolves when the initial request is handled.
   */
  async function start(profile) {
    onStart();
    setJob({ state: "starting", profile });
    try {
      const current = await getAssessmentStatus();
      const active = ["running", "cancelling"].includes(current.state);
      setJob(active ? current : await startAssessment(profile));
    } catch (error) {
      setJob({ state: "disconnected", message: error.message });
    }
  }

  /** Check whether the local service is available without starting a scan. */
  async function reconnect() {
    setJob({ state: "starting" });
    try {
      setJob(await getAssessmentStatus());
    } catch (error) {
      setJob({ state: "disconnected", message: error.message });
    }
  }

  /** A completion can race with cancellation; reconcile with the server. */
  async function cancel() {
    setJob({ ...job, state: "stopping" });
    try {
      setJob(await cancelAssessment());
    } catch {
      try {
        setJob(await getAssessmentStatus());
      } catch (error) {
        setJob({ state: "disconnected", message: error.message });
      }
    }
  }

  return (
    <section className="assessment" aria-labelledby="assessment-title">
      <div className="assessment__copy">
        <h2 id="assessment-title" aria-live="polite">{heading}</h2>
        <p>Revisamos los puertos de este equipo (127.0.0.1) para ayudarte a
          protegerlo. Es una revisión local, no una prueba de si está expuesto
          desde Internet.</p>
        <p className="assessment__modes">
          A fondo revisa los 65.535 puertos TCP y puede tardar. El análisis rápido
          revisa una lista curada de puertos comunes, con más del 70% menos de
          comprobaciones.
        </p>
        <p>Para que funcione bien, no cierres la ventana del servicio mientras
          corre el análisis. El análisis completo puede tardar; podés cancelarlo
          en cualquier momento con «Cancelar análisis».</p>
        {busy && total > 0 && (
          <div className="assessment__progress">
            <progress aria-label="Puertos revisados" value={completed} max={total} />
            <span>{completed} de {total} puertos revisados</span>
            <strong>{percent} %</strong>
          </div>
        )}
        {state === "disconnected" && (
          <div role="alert" className="assessment__help">
            <p>{job.message}</p>
            <ol>
              <li>En la carpeta del proyecto, ejecutá <code>iniciar.bat</code> o
                abrí una terminal allí y ejecutá{" "}
                <code>python -m portscanner.local_server</code>.</li>
              <li>Dejá abierta la ventana del servicio mientras usás la app y
                durante el análisis.</li>
              <li>Cuando esté listo, pulsá «Volver a conectar» para comprobar
                la conexión, o pulsá «Analizar el equipo a fondo» o «Análisis
                rápido del equipo» para empezar.</li>
            </ol>
            <p>El análisis completo puede tardar. Podés cancelarlo en cualquier
              momento con «Cancelar análisis».</p>
            <button
              type="button"
              className="assessment__action"
              onClick={reconnect}
              disabled={disabled}
            >
              Volver a conectar
            </button>
          </div>
        )}
        {state === "failed" && <p role="alert">Revisá la terminal de Python y volvé a intentarlo.</p>}
        {state === "cancelled" && <p>No se generó un reporte. Podés iniciar otro análisis.</p>}
        {state === "running" && (
          <button key="cancel" type="button" className="assessment__action" onClick={cancel}>
            Cancelar análisis
          </button>
        )}
        {!busy && (
          <div className="assessment__actions">
            <button
              type="button"
              className="assessment__action"
              onClick={() => start("full")}
              disabled={disabled}
            >
              Analizar el equipo a fondo
            </button>
            <button
              type="button"
              className="assessment__action assessment__action--quick"
              onClick={() => start("quick")}
              disabled={disabled}
            >
              Análisis rápido del equipo
            </button>
          </div>
        )}
      </div>
      <svg className="assessment__radar" viewBox="0 0 200 200" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeOpacity=".45">
          {[30, 58, 86].map(r => <circle key={r} cx="100" cy="100" r={r} />)}
          <path d="M100 5v190M5 100h190" />
        </g>
        <path fill="currentColor" opacity=".16" d="M100 100V14A86 86 0 0 1 174 57Z" />
        <path stroke="currentColor" strokeWidth="2" d="M100 100L174 57" />
        <g fill="currentColor">
          <circle cx="100" cy="100" r="5" /><circle cx="147" cy="66" r="4" />
          <circle cx="61" cy="124" r="4" /><circle cx="121" cy="162" r="3" />
        </g>
      </svg>
    </section>
  );
}
