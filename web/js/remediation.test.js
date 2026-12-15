import assert from "node:assert/strict";
import test from "node:test";
import { buildRemediationPlan } from "./remediation.js";

test("prioritizes bilingual risks and preserves source order within groups", () => {
  const alerts = ["?", "BAJO", "medium", " HIGH ", "Alto", "medio", "low"]
    .map((risk) => ({ risk, recommendation: "Review" }));
  const plan = buildRemediationPlan(alerts);
  assert.deepEqual(plan.map(({ risk, actions }) =>
    [risk, actions.map(({ finding }) => finding)]
  ), [
    ["HIGH", [4, 5]],
    ["MEDIUM", [3, 6]],
    ["LOW", [2, 7]],
    ["UNKNOWN", [1]],
  ]);
});

test("keeps missing risks pending and skips blank actions without renumbering", () => {
  assert.deepEqual(buildRemediationPlan([
    {}, { recommendation: "" }, { recommendation: "   " }, { recommendation: " Check " },
  ]), [{ risk: "UNKNOWN", actions: [{ finding: 4, text: "Check" }] }]);
});

test("returns no groups without actionable recommendations", () => {
  assert.deepEqual(buildRemediationPlan([]), []);
  assert.deepEqual(buildRemediationPlan([{ risk: "HIGH" }, { recommendation: " " }]), []);
});

test("leaves the original order, risk labels and whitespace intact", () => {
  const alerts = [
    { risk: "bajo", recommendation: " Check " },
    { risk: "alto", recommendation: "Review" },
  ];
  const original = structuredClone(alerts);
  buildRemediationPlan(alerts);
  assert.deepEqual(alerts, original);
});
