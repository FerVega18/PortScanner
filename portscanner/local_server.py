"""Serve the fixed loopback assessment to the local Vite viewer only."""

import json
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Any, Dict

from .local_assessment import LocalAssessment
from .scanner import LOOPBACK

_ORIGINS = {
    f"http://{host}:{port}"
    for host in ("127.0.0.1", "localhost")
    for port in (5173, 4173)
}
_ROUTES = {
    "/api/assessment/start": "POST",
    "/api/assessment/start/full": "POST",
    "/api/assessment/start/quick": "POST",
    "/api/assessment/status": "GET",
    "/api/assessment/cancel": "POST",
    "/api/assessment/report": "GET",
}
_START_PROFILES = {
    "/api/assessment/start": "full",
    "/api/assessment/start/full": "full",
    "/api/assessment/start/quick": "quick",
}


class LocalServer(HTTPServer):
    """Serialize short requests while the controller runs in the background."""

    def __init__(self, port: int = 8765) -> None:
        """Bind only to IPv4 loopback; tests use port zero for a free port."""
        self.assessment = LocalAssessment()
        super().__init__((LOOPBACK, port), AssessmentHandler)


class AssessmentHandler(BaseHTTPRequestHandler):
    """Reject untrusted requests before accessing the shared controller."""

    server: LocalServer
    timeout = 3

    def _reply(self, code: int, data: Dict[str, Any]) -> None:
        """Send non-cacheable JSON without reflecting arbitrary origins."""
        body = b"" if code == 204 else json.dumps(data).encode("utf-8")
        self.send_response(code)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Vary", "Origin")
        self.send_header("Content-Type", "application/json; charset=utf-8")
        if code != 204:
            self.send_header("Content-Length", str(len(body)))
        if code != 403:
            self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
        if code == 204:
            self.send_header("Access-Control-Allow-Methods", _ROUTES[self.path])
            self.send_header("Access-Control-Allow-Headers", "X-Local-Viewer")
        self.end_headers()
        self.wfile.write(body)

    def _handle(self) -> None:
        """Validate browser origin, host, route and method before dispatch."""
        origins = self.headers.get_all("Origin", [])
        host = f"{LOOPBACK}:{self.server.server_port}"
        if (
            len(origins) != 1
            or origins[0] not in _ORIGINS
            or self.headers.get_all("Host") != [host]
        ):
            self._reply(403, {"error": "forbidden"})
            return
        method = _ROUTES.get(self.path)
        if not method:
            self._reply(404, {"error": "unknown_route"})
            return
        if "Transfer-Encoding" in self.headers or self.headers.get_all(
            "Content-Length", ["0"]
        ) != ["0"]:
            self._reply(400, {"error": "unexpected_body"})
            return
        if self.command == "OPTIONS":
            if self.headers.get("Access-Control-Request-Method") != method:
                self._reply(403, {"error": "forbidden"})
            else:
                self._reply(204, {})
            return
        if self.command != method:
            self._reply(405, {"error": "wrong_method"})
            return
        if self.headers.get_all("X-Local-Viewer") != ["1"]:
            self._reply(403, {"error": "forbidden"})
            return

        job = self.server.assessment
        if method == "POST":
            try:
                if self.path in _START_PROFILES:
                    accepted = job.start(_START_PROFILES[self.path])
                else:
                    accepted = job.cancel()
            except RuntimeError:
                self._reply(503, {"error": "unavailable"})
                return
            if not accepted:
                self._reply(409, {"error": "invalid_state"})
                return

        snapshot = job.status()
        report = snapshot.pop("report")
        if self.path.endswith("/report"):
            if snapshot["state"] != "completed" or report is None:
                self._reply(409, {"error": "report_not_ready"})
            else:
                self._reply(200, report)
            return
        self._reply(202 if method == "POST" else 200, snapshot)

    do_OPTIONS = do_GET = do_POST = _handle


def main() -> None:
    """Run the local service until interrupted."""
    with LocalServer() as server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.assessment.cancel()


if __name__ == "__main__":
    main()
