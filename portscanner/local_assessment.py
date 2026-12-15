"""Coordinate one local-only assessment for the desktop viewer."""

import json
import logging
from pathlib import Path
from threading import Event, Lock, Thread
from typing import Any, Dict

from .reporter import SecurityReporter
from .scanner import LOOPBACK, PortScanner

_PORTS = range(1, 65536)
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

    def status(self) -> Dict[str, Any]:
        """Return a consistent progress snapshot and the final report if ready."""
        with self._lock:
            return {
                "state": self._state,
                "completed": self._completed,
                "total": len(_PORTS),
                "report": self._report,
            }

    def start(self) -> bool:
        """Start in the background, returning False if already active."""
        with self._lock:
            if self._state in ("running", "cancelling"):
                return False
            self._cancel.clear()
            self._completed = 0
            self._report = None
            self._state = "running"
            try:
                Thread(target=self._run, name="local-assessment").start()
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

    def _run(self) -> None:
        """Publish a report only after all checks finish successfully."""
        try:
            config = json.loads(_CONFIG.read_text(encoding="utf-8"))
            reporter = SecurityReporter(config)
            # Windows can take over two seconds to refuse a loopback connection.
            scanner = PortScanner(timeout=3.0)
            open_results = []
            for result in scanner.scan_loopback(_PORTS, self._cancel):
                if result["state"] == "open":
                    open_results.append(result)
                with self._lock:
                    self._completed += 1

            report = None
            if not self._cancel.is_set():
                summary = scanner.get_summary()
                if summary["total_scanned"] != len(_PORTS):
                    raise RuntimeError("Incomplete local assessment")
                report = reporter.generate_report(LOOPBACK, open_results, summary)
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
