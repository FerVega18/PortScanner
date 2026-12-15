import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { parseReportJson, reportFilename, serializeReportJson } from "./report.js";
import { getRiskLabel } from "./risk.js";
import { buildFindingDetails } from "./finding.js";
import { buildRemediationPlan } from "./remediation.js";

const demoUrl = new URL("../src/data/demo-report.json", import.meta.url);

test("demo preserves its identity and filename after download and reopening", () => {
  const demo = parseReportJson(readFileSync(demoUrl, "utf8"));
  const reopened = parseReportJson(serializeReportJson(demo));
  assert.deepEqual(reopened, demo);
  assert.equal(reopened.scan_metadata.is_demo, true);
  assert.equal(
    reportFilename(reopened.scan_metadata),
    "scan_report_192_0_2_10_2026-12-11.json",
  );
});

test("demo lists two prioritized recommendations and a closed port", () => {
  const demo = parseReportJson(readFileSync(demoUrl, "utf8"));
  const { alerts } = demo.security_analysis;
  assert.deepEqual(alerts.map((item) => item.risk), ["ALTO", "MEDIO"]);
  assert.ok(alerts.every((item) => item.message && item.recommendation));
  assert.deepEqual(demo.closed_ports, [3389]);
  assert.equal(demo.statistics.closed_count, demo.closed_ports.length);
  assert.equal(demo.statistics.open_count, demo.open_ports_details.length);
  assert.equal(demo.statistics.total_scanned, 3);
});

test("demo cards prefer separate educational details over legacy messages", () => {
  const demo = parseReportJson(readFileSync(demoUrl, "utf8"));
  for (const alert of demo.security_analysis.alerts) {
    const details = buildFindingDetails(alert);
    assert.equal(details.isReportText, false);
    for (const field of ["observation", "impact", "uncertainty", "recommendation"]) {
      assert.ok(alert[field].trim());
      assert.equal(details[field], alert[field]);
    }
  }
});

const validReport = {
  scan_metadata: { target_ip: "127.0.0.1" },
  statistics: {
    total_scanned: 2,
    open_count: 1,
    closed_count: 1,
    filtered_count: 0,
    error_count: 0,
  },
  security_analysis: { alerts: [] },
};

test("legacy text is attributed, even with a blank observation", () => {
  const legacy = { message: "Aviso original", recommendation: "Revisá el servicio." };
  for (const alert of [legacy, { ...legacy, observation: "  " }]) {
    const details = buildFindingDetails(alert);
    assert.equal(details.isReportText, true);
    assert.equal(details.observation, legacy.message);
    assert.equal(details.recommendation, legacy.recommendation);
    assert.match(details.impact, /no detalla/);
    assert.match(details.uncertainty, /no confirma/);
  }
});

test("missing and blank fields produce display text only, never plan actions", () => {
  const alerts = [{}, { port: 0, service: " ", message: " ", impact: " ",
    uncertainty: " ", recommendation: " " }];
  const json = JSON.stringify({ ...validReport, security_analysis: { alerts } });
  const report = parseReportJson(json);
  const cards = report.security_analysis.alerts.map(buildFindingDetails);
  assert.equal(cards[0].port, "No indicado");
  assert.equal(cards[1].port, "0");
  for (const card of cards) {
    assert.equal(card.service, "No indicado");
    assert.equal(card.isReportText, false);
    assert.match(card.observation, /no describe/);
    assert.match(card.impact, /no detalla/);
    assert.match(card.uncertainty, /no confirma/);
    assert.match(card.recommendation, /no incluye/);
  }
  assert.deepEqual(buildRemediationPlan(report.security_analysis.alerts), []);
  assert.deepEqual(JSON.parse(serializeReportJson(report)), JSON.parse(json));
});

test("rejects non-text educational fields", () => {
  for (const field of ["observation", "impact", "uncertainty"]) {
    const security_analysis = { alerts: [{ [field]: 42 }] };
    assert.throws(() => parseReportJson(JSON.stringify({ ...validReport, security_analysis })),
      new RegExp(field));
  }
});

/**
 * Verify that valid scanner JSON is returned as report data.
 *
 * @returns {void}
 * @example
 * test("parses a valid scanner report", parsesValidScannerReport);
 */
function parsesValidScannerReport() {
  assert.deepEqual(parseReportJson(JSON.stringify(validReport)), validReport);
}
test("parses a valid scanner report", parsesValidScannerReport);

test("localized reports retain original risk strings when exported", () => {
  for (const levels of [["HIGH", "MEDIUM", "LOW"], ["ALTO", "MEDIO", "BAJO"]]) {
    const original = {
      ...validReport,
      security_analysis: {
        risk_level: levels[0],
        alerts: [...levels, "CRITICAL", undefined].map((risk) => ({ risk })),
      },
    };
    const json = JSON.stringify(original);
    const report = parseReportJson(json);
    const { risk_level, alerts } = report.security_analysis;
    assert.equal(getRiskLabel(risk_level), "Alto");
    assert.deepEqual(alerts.map(({ risk }) => getRiskLabel(risk)), [
      "Alto", "Medio", "Bajo", "Sin clasificar", "Sin clasificar",
    ]);
    assert.deepEqual(JSON.parse(serializeReportJson(report)), JSON.parse(json));
  }
});

test("downloads readable JSON that reopens with all recommendations", () => {
  const report = {
    ...validReport,
    security_analysis: {
      alerts: [{ port: 80, message: "Servicio local", recommendation: "Revisá el servicio" }],
    },
  };
  const json = serializeReportJson(report);
  assert.ok(json.startsWith('{\n  "scan_metadata": {'));
  assert.deepEqual(parseReportJson(json), report);
});

test("uses the scan date and replaces IP dots in download names", () => {
  const metadata = {
    ...validReport.scan_metadata,
    scan_timestamp: "2026-12-11T23:30:00-06:00",
  };
  assert.equal(reportFilename(metadata, "old.json"), "scan_report_127_0_0_1_2026-12-11.json");
});

test("falls back to the original or a safe default name", () => {
  assert.equal(reportFilename(validReport.scan_metadata, "demo.json"), "demo.json");
  assert.equal(reportFilename(validReport.scan_metadata), "scan_report.json");
  assert.equal(reportFilename({
    target_ip: "../demo",
    scan_timestamp: "2026-12-11",
  }, "../demo.json"), "scan_report.json");
});

/**
 * Verify that malformed JSON produces a clear parser error.
 *
 * @returns {void}
 * @example
 * test("rejects malformed JSON", rejectsMalformedJson);
 */
function rejectsMalformedJson() {
  assert.throws(
    () => parseReportJson("{"),
    /no contiene JSON válido/,
  );
}
test("rejects malformed JSON", rejectsMalformedJson);

/**
 * Verify that JSON without required scan statistics is rejected.
 *
 * @returns {void}
 * @example
 * test("rejects JSON without scanner statistics", rejectsMissingStatistics);
 */
function rejectsMissingStatistics() {
  assert.throws(
    () =>
      parseReportJson(
        JSON.stringify({ scan_metadata: validReport.scan_metadata }),
      ),
    /no incluye estadísticas/,
  );
}
test("rejects JSON without scanner statistics", rejectsMissingStatistics);

/**
 * Verify that malformed alert entries do not reach the React view.
 *
 * @returns {void}
 * @example
 * test("rejects malformed security alerts", rejectsMalformedAlerts);
 */
function rejectsMalformedAlerts() {
  const report = {
    ...validReport,
    security_analysis: { alerts: [null] },
  };

  assert.throws(
    () => parseReportJson(JSON.stringify(report)),
    /alerta no válida/,
  );
}
test("rejects malformed security alerts", rejectsMalformedAlerts);
