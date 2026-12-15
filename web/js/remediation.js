import { normalizeRisk } from "./risk.js";

/**
 * Group recommendations without changing the report or renumbering findings.
 * @param {Array<{risk?: string, recommendation?: string}>} alerts - Validated alerts.
 * @returns {Array<{risk: string, actions: Array<{finding: number, text: string}>}>}
 * Nonempty groups in priority order, with one-based source references.
 */
export function buildRemediationPlan(alerts) {
  const groups = new Map(
    ["HIGH", "MEDIUM", "LOW", "UNKNOWN"].map((risk) => [risk, []])
  );

  alerts.forEach((alert, index) => {
    const text = alert.recommendation?.trim();
    if (text) {
      groups.get(normalizeRisk(alert.risk)).push({ finding: index + 1, text });
    }
  });

  return Array.from(groups, ([risk, actions]) => ({ risk, actions }))
    .filter(({ actions }) => actions.length > 0);
}
