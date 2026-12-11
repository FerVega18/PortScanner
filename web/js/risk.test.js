import assert from "node:assert/strict";
import test from "node:test";
import { getRiskLabel, normalizeRisk } from "./risk.js";

for (const [key, spanish, label] of [
  ["HIGH", "ALTO", "Alto"],
  ["MEDIUM", "MEDIO", "Medio"],
  ["LOW", "BAJO", "Bajo"],
]) {
  test(`${key} and ${spanish} share a display key and Spanish label`, () => {
    for (const value of [key, spanish, key.toLowerCase(), ` ${label} `]) {
      assert.equal(normalizeRisk(value), key);
      assert.equal(getRiskLabel(value), label);
    }
  });
}

test("unrecognized and missing risks remain unclassified", () => {
  for (const value of [undefined, null, "", "  ", "CRITICAL", "other"]) {
    assert.equal(normalizeRisk(value), "UNKNOWN");
    assert.equal(getRiskLabel(value), "Sin clasificar");
  }
});
