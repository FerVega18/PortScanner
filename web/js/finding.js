/**
 * @typedef {object} Finding
 * @property {number|string} [port]
 * @property {string} [service]
 * @property {string} [risk]
 * @property {string} [message]
 * @property {string} [observation]
 * @property {string} [impact]
 * @property {string} [uncertainty]
 * @property {string} [recommendation]
 */

/**
 * Prepare display-only details without interpreting legacy prose as evidence.
 * @param {Finding} alert - Validated report alert.
 * @returns {object} Card text and legacy attribution, never stored in the report.
 */
export function buildFindingDetails(alert) {
  const observation = alert.observation?.trim();
  const message = alert.message?.trim();
  return {
    port: String(alert.port ?? "").trim() || "No indicado",
    service: alert.service?.trim() || "No indicado",
    isReportText: !observation && Boolean(message),
    observation: observation || message || "El reporte no describe la observación.",
    impact: alert.impact?.trim() || "El reporte no detalla el impacto por separado.",
    uncertainty: alert.uncertainty?.trim() ||
      "Esta alerta por sí sola no confirma una vulnerabilidad.",
    recommendation: alert.recommendation?.trim() ||
      "El reporte no incluye una recomendación específica para este hallazgo.",
  };
}
