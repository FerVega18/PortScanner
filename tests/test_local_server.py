"""Exercise the HTTP boundary without starting the full assessment."""

import json
import unittest
from http.client import HTTPConnection
from threading import Thread
from typing import Any, Dict, Tuple
from unittest.mock import create_autospec

from portscanner.local_assessment import LocalAssessment
from portscanner.local_server import LocalServer

ORIGIN = "http://127.0.0.1:5173"
HEADERS = {"Origin": ORIGIN, "X-Local-Viewer": "1"}


class LocalServerTests(unittest.TestCase):
    """Use real loopback HTTP requests and a simulated controller."""

    def setUp(self) -> None:
        """Bind a temporary port and substitute the controller before serving."""
        self.server = LocalServer(0)
        self.job = create_autospec(LocalAssessment, instance=True)
        self.server.assessment = self.job
        self.job.status.side_effect = lambda: {
            "state": "running", "completed": 1, "total": 2, "report": None
        }
        thread = Thread(target=self.server.serve_forever, args=(0.01,))
        thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(thread.join)
        self.addCleanup(self.server.shutdown)

    def request(
        self, method: str, action: str, headers: Dict[str, str] = HEADERS,
        body: bytes = b"",
    ) -> Tuple[int, Dict[str, str], Any]:
        """Return HTTP status, response headers and decoded JSON."""
        connection = HTTPConnection(*self.server.server_address, timeout=3)
        try:
            connection.request(method, "/api/assessment/" + action, body, headers)
            response = connection.getresponse()
            raw = response.read()
            return response.status, dict(response.getheaders()), json.loads(raw) if raw else None
        finally:
            connection.close()

    def test_preflight_is_read_only(self) -> None:
        """Allow only the expected browser method and viewer header."""
        self.assertEqual(self.server.server_address[0], "127.0.0.1")
        headers = {
            "Origin": ORIGIN,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "x-local-viewer",
        }
        code, reply, _ = self.request("OPTIONS", "start", headers)
        self.assertEqual(code, 204)
        self.assertEqual(reply["Access-Control-Allow-Origin"], ORIGIN)
        self.assertEqual(reply["Access-Control-Allow-Methods"], "POST")
        self.assertEqual(reply["Access-Control-Allow-Headers"], "X-Local-Viewer")
        self.assertEqual(self.request("OPTIONS", "status", headers)[0], 403)
        self.assertFalse(self.job.mock_calls)

    def test_untrusted_requests_never_reach_controller(self) -> None:
        """Reject missing and lookalike origins, wrong hosts and plain forms."""
        for headers in [
            {}, {"Origin": ORIGIN}, {"X-Local-Viewer": "1"},
            {**HEADERS, "Origin": "null"},
            {**HEADERS, "Origin": "http://localhost.example:5173"},
            {**HEADERS, "Host": "example.org"},
        ]:
            for method, route in [("POST", "start"), ("GET", "report")]:
                code, reply, _ = self.request(method, route, headers)
                self.assertEqual(code, 403)
                self.assertNotIn("Access-Control-Allow-Origin", reply)
        self.assertFalse(self.job.mock_calls)

    def test_no_parameters_or_wrong_methods(self) -> None:
        """No request may configure the assessment scope."""
        self.assertEqual(self.request("POST", "start?ports=1")[0], 404)
        self.assertEqual(self.request("POST", "start/custom")[0], 404)
        self.assertEqual(self.request("POST", "start", body=b"{}")[0], 400)
        self.assertEqual(self.request("GET", "start")[0], 405)
        self.assertEqual(self.request("POST", "status")[0], 405)
        self.assertFalse(self.job.mock_calls)

    def test_commands_and_conflicts(self) -> None:
        """Fixed scan profiles and cancellation return progress or conflicts."""
        for action, profile in (
            ("start", "full"),
            ("start/full", "full"),
            ("start/quick", "quick"),
            ("cancel", None),
        ):
            command = self.job.start if profile is not None else self.job.cancel
            command.reset_mock()
            command.return_value = True
            code, headers, data = self.request("POST", action)
            if profile is None:
                command.assert_called_once_with()
            else:
                command.assert_called_once_with(profile)
            self.assertEqual(code, 202)
            self.assertEqual(headers["Cache-Control"], "no-store")
            self.assertEqual(data["completed"], 1)
            command.return_value = False
            self.assertEqual(self.request("POST", action)[0], 409)

    def test_report_requires_completion(self) -> None:
        """Keep reports out of progress responses and reject partial results."""
        self.assertEqual(self.request("GET", "report")[0], 409)
        report = {"statistics": {"total_scanned": 2}}
        self.job.status.side_effect = lambda: {
            "state": "completed", "completed": 2, "total": 2, "report": report
        }
        self.assertNotIn("report", self.request("GET", "status")[2])
        self.assertEqual(self.request("GET", "report")[2], report)
