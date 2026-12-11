const aliases = new Map([
  ["HIGH", "HIGH"], ["ALTO", "HIGH"],
  ["MEDIUM", "MEDIUM"], ["MEDIO", "MEDIUM"],
  ["LOW", "LOW"], ["BAJO", "LOW"],
]);

const labels = {
  es: {
    HIGH: "Alto",
    MEDIUM: "Medio",
    LOW: "Bajo",
    UNKNOWN: "Sin clasificar",
  },
};

/**
 * @param {unknown} value - Original report risk.
 * @returns {string} Canonical display key without changing the report.
 */
export function normalizeRisk(value) {
  if (typeof value !== "string") return "UNKNOWN";
  return aliases.get(value.trim().toUpperCase()) ?? "UNKNOWN";
}

/**
 * @param {unknown} value - Original or canonical risk.
 * @returns {string} Spanish risk label.
 */
export function getRiskLabel(value) {
  return labels.es[normalizeRisk(value)];
}
