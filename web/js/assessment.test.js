import assert from "node:assert/strict";
import test from "node:test";
import {
  startAssessment, getAssessmentStatus, cancelAssessment, getAssessmentReport,
} from "./assessment.js";

const report = {
  scan_metadata: { target_ip: "127.0.0.1", scan_timestamp: "2026-12-15T09:30:00.123456" },
  statistics: { total_scanned: 2, open_count: 1, closed_count: 1, filtered_count: 0 },
  security_analysis: { alerts: [] },
};

test("uses only fixed local routes, no credentials, redirects or request bodies", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push([url, options.method]);
    assert.equal(options.body, undefined);
    assert.equal(options.headers["X-Local-Viewer"], "1");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    return Response.json(url.endsWith("/report") ? report :
      { state: "running", completed: 1, total: 2 });
  });
  await startAssessment();
  assert.equal((await getAssessmentStatus()).completed, 1);
  await cancelAssessment();
  assert.deepEqual(await getAssessmentReport(), report);
  const base = "http://127.0.0.1:8765/api/assessment";
  assert.deepEqual(calls, [
    [base + "/start/full", "POST"], [base + "/status", "GET"],
    [base + "/cancel", "POST"], [base + "/report", "GET"],
  ]);
});

test("quick assessment uses the fixed quick route", async (t) => {
  let calledUrl;
  t.mock.method(globalThis, "fetch", async (url) => {
    calledUrl = url;
    return Response.json({
      state: "running", completed: 0, total: 92, profile: "quick",
    });
  });

  assert.deepEqual(await startAssessment("quick"), {
    state: "running", completed: 0, total: 92, profile: "quick",
  });
  assert.equal(calledUrl, "http://127.0.0.1:8765/api/assessment/start/quick");
});

test("cancellation remains distinct from success even at 100 percent", async (t) => {
  for (const state of ["idle", "running", "cancelling", "cancelled", "failed", "completed"]) {
    const data = { state, completed: state === "idle" ? 0 : 2, total: 2 };
    const mock = t.mock.method(globalThis, "fetch", async () => Response.json(data));
    assert.deepEqual(await getAssessmentStatus(), data);
    mock.mock.restore();
  }
});

test("rejects invalid progress and malformed responses", async (t) => {
  let body;
  t.mock.method(globalThis, "fetch", async () => new Response(body));
  for (body of [
    "not JSON", "null", '{"state":"unknown","completed":1,"total":2}',
    '{"state":"running","completed":3,"total":2}',
    '{"state":"completed","completed":1,"total":2}',
  ]) {
    await assert.rejects(getAssessmentStatus(), /válido/);
  }
});

test("rejects invalid, synthetic, remote or undated reports", async (t) => {
  let data = {};
  t.mock.method(globalThis, "fetch", async () => Response.json(data));
  await assert.rejects(getAssessmentReport(), /metadatos/);
  for (const change of [{ is_demo: true }, { target_ip: "192.0.2.1" }, { scan_timestamp: "" }]) {
    data = { ...report, scan_metadata: { ...report.scan_metadata, ...change } };
    await assert.rejects(getAssessmentReport(), /análisis local/);
  }
});

test("distinguishes conflicts, denials and unavailable service", async (t) => {
  let status = 409;
  t.mock.method(globalThis, "fetch", async () => {
    if (!status) throw new TypeError("offline");
    return new Response("", { status });
  });
  await assert.rejects(startAssessment(), /estado actual/);
  status = 403;
  await assert.rejects(cancelAssessment(), /403/);
  status = 0;
  await assert.rejects(getAssessmentStatus(), /servicio local en 127\.0\.0\.1:8765/);
});
