"""Coordinate one local-only assessment for the desktop viewer."""

import json
import logging
from pathlib import Path
from threading import Event, Lock, Thread
from typing import Any, Dict, Sequence

from .reporter import SecurityReporter
from .scanner import LOOPBACK, PortScanner

_PORTS = range(1, 65536)
_QUICK_PORTS = (
    20, 21, 22, 23, 25, 53, 79, 80, 81, 88, 110, 111, 113, 119, 135, 139,
    143, 179, 199, 389, 427, 443, 444, 445, 465, 502, 515, 548, 554, 587,
    593, 631, 636, 646, 873, 990, 993, 995, 1025, 1080, 1099, 1433, 1521,
    1723, 1883, 2049, 2082, 2083, 2181, 2375, 2376, 2483, 2484, 3000, 3128,
    3268, 3269, 3306, 3389, 3690, 4443, 5000, 5001, 5005, 5432, 5555, 5601,
    5672, 5900, 5985, 5986, 6000, 6379, 6443, 7001, 7443, 8000, 8008, 8080,
    8081, 8088, 8443, 8888, 9000, 9001, 9090, 9200, 9300, 9418, 10000,
    11211, 27017,
)
_CONFIG = Path(__file__).with_name("config.json")
logger = logging.getLogger(__name__)


class LocalAssessment:
    """Share one controller across all requests in the local service."""

    def __init__(self) -> None:
        """Initialize an idle controller without opening any sockets."""
        self._lock = Lock()
        self._cancel = Event()
        self._state = "idle"
        self._completed = 0
        self._report = None
        self._profile = "full"
        self._ports: Sequence[int] = _PORTS

    def status(self) -> Dict[str, Any]:
        """Return a consistent progress snapshot and the final report if ready."""
        with self._lock:
            return {
                "state": self._state,
                "completed": self._completed,
                "total": len(self._ports),
                "profile": self._profile,
                "report": self._report,
            }

    def start(self, profile: str = "full") -> bool:
        """Start in the background, returning False if already active."""
        if profile == "quick":
            ports = _QUICK_PORTS
        elif profile == "full":
            ports = _PORTS
        else:
            raise ValueError("Unknown assessment profile")

        with self._lock:
            if self._state in ("running", "cancelling"):
                return False
            self._cancel.clear()
            self._completed = 0
            self._report = None
            self._profile = profile
            self._ports = ports
            self._state = "running"
            try:
                Thread(
                    target=self._run,
                    args=(profile, ports),
                    name="local-assessment",
                ).start()
            except RuntimeError:
                self._state = "failed"
                raise
            return True

    def cancel(self) -> bool:
        """Request a stop without reporting completion before workers drain."""
        with self._lock:
            if self._state != "running":
                return False
            self._state = "cancelling"
            self._cancel.set()
            return True

    def _run(self, profile: str, ports: Sequence[int]) -> None:
        """Publish a report only after all checks finish successfully."""
        try:
            config = json.loads(_CONFIG.read_text(encoding="utf-8"))
            reporter = SecurityReporter(config)
            # Windows can take over two seconds to refuse a loopback connection.
            scanner = PortScanner(timeout=3.0)
            open_results = []
            for result in scanner.scan_loopback(ports, self._cancel):
                if result["state"] == "open":
                    open_results.append(result)
                with self._lock:
                    self._completed += 1

            report = None
            if not self._cancel.is_set():
                summary = scanner.get_summary()
                if summary["total_scanned"] != len(ports):
                    raise RuntimeError("Incomplete local assessment")
                report = reporter.generate_report(LOOPBACK, open_results, summary)
                report["scan_metadata"]["scan_profile"] = profile
            with self._lock:
                if self._cancel.is_set():
                    self._state = "cancelled"
                else:
                    self._report = report
                    self._state = "completed"
        except Exception:
            # A background exception must never leave the UI stuck on running.
            logger.exception("Local assessment failed")
            with self._lock:
                self._state = "failed"
