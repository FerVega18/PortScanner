import { parseReportJson } from "./report.js";

const endpoint = "http://127.0.0.1:8765/api/assessment";
const states = new Set(["idle", "running", "cancelling", "cancelled", "completed", "failed"]);
const profiles = new Set(["quick", "full"]);

/** Only fixed routes are exposed; no target or port options come from React. */
async function request(action, method = "GET") {
  let response;
  let text;
  try {
    response = await fetch(`${endpoint}/${action}`, {
      method,
      headers: { "X-Local-Viewer": "1" },
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    text = await response.text();
  } catch {
    throw new Error("No se pudo conectar con el servicio local en 127.0.0.1:8765.");
  }
  if (response.status === 409) {
    throw new Error("La acción no está disponible en el estado actual del análisis.");
  }
  if (!response.ok) {
    throw new Error(`El servicio local rechazó la solicitud (${response.status}).`);
  }
  return text;
}

/** Validate progress before showing it; a full counter alone is not success. */
async function progress(action, method) {
  const text = await request(action, method);
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("El servicio local no devolvió JSON válido.");
  }
  const { state, completed, total } = data ?? {};
  const profile = data?.profile;
  if (!states.has(state) || !Number.isInteger(total) || total < 1 || total > 65535 ||
      !Number.isInteger(completed) || completed < 0 || completed > total ||
      (state === "completed" && completed !== total) ||
      (profile !== undefined && !profiles.has(profile))) {
    throw new Error("El progreso recibido no es válido.");
  }
  return profile === undefined
    ? { state, completed, total }
    : { state, completed, total, profile };
}

/**
 * Start the selected fixed-scope local assessment.
 *
 * @param {"quick" | "full"} profile - Curated common ports or full TCP range.
 * @returns {Promise<object>} Initial progress for the selected profile.
 */
export function startAssessment(profile = "full") {
  if (!profiles.has(profile)) {
    return Promise.reject(new Error("El perfil de análisis no es válido."));
  }
  return progress(`start/${profile}`, "POST");
}

/** @returns {Promise<object>} Current progress without the report payload. */
export function getAssessmentStatus() {
  return progress("status", "GET");
}

/** @returns {Promise<object>} State after requesting cooperative cancellation. */
export function cancelAssessment() {
  return progress("cancel", "POST");
}

/** @returns {Promise<object>} Validated real local report, ready for the viewer. */
export async function getAssessmentReport() {
  const report = parseReportJson(await request("report"));
  const { target_ip, is_demo, scan_timestamp } = report.scan_metadata;
  if (target_ip !== "127.0.0.1" || is_demo || !Number.isFinite(Date.parse(scan_timestamp))) {
    throw new Error("El reporte no corresponde a un análisis local con fecha válida.");
  }
  return report;
}
