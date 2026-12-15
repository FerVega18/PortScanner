"""Exercise the local controller with simulated checks and two temporary ports."""

import errno
import socket
import time
import unittest
from datetime import datetime
from threading import Event
from typing import Any, Dict
from unittest.mock import patch

from portscanner import local_assessment as local


class LocalAssessmentTests(unittest.TestCase):
    """Check progress, terminal states and report integrity."""

    def setUp(self) -> None:
        """Use an independent controller for each test."""
        self.job = local.LocalAssessment()

    def finish(self) -> Dict[str, Any]:
        """Wait for a terminal state with a fixed test deadline."""
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            status = self.job.status()
            if status["state"] not in ("running", "cancelling"):
                return status
            time.sleep(0.01)
        self.job.cancel()
        self.fail("Local assessment did not finish")

    def test_fixed_scope(self) -> None:
        """Check the full range without starting an assessment."""
        self.assertEqual(local._PORTS, range(1, 65536))
        self.assertGreaterEqual(len(local._QUICK_PORTS), 1)
        self.assertLess(len(local._QUICK_PORTS), 0.3 * len(local._PORTS))
        self.assertEqual(self.job.status()["state"], "idle")
        self.assertFalse(self.job.cancel())

    def test_cancel_and_restart(self) -> None:
        """Pause the second simulated attempt to observe intermediate states."""
        entered, release = Event(), Event()

        def connect(address: tuple) -> int:
            if address[1] == 2:
                entered.set()
                release.wait(5)
            return errno.ECONNREFUSED

        with patch.object(local, "_PORTS", range(1, 4)), patch(
            "portscanner.scanner._LOCAL_WORKERS", 1
        ), patch("portscanner.scanner.socket.socket") as create:
            create.return_value.connect_ex.side_effect = connect
            self.assertTrue(self.job.start())
            try:
                self.assertTrue(entered.wait(3))
                self.assertEqual(self.job.status()["completed"], 1)
                self.assertFalse(self.job.start())
                self.assertTrue(self.job.cancel())
                self.assertEqual(self.job.status()["state"], "cancelling")
                self.assertFalse(self.job.start())
            finally:
                release.set()
            status = self.finish()
            self.assertEqual(status["state"], "cancelled")
            self.assertEqual(status["completed"], 2)
            self.assertIsNone(status["report"])
            self.assertTrue(self.job.start())
            status = self.finish()
            self.assertEqual(status["state"], "completed")
            self.assertEqual(status["completed"], 3)
            self.assertEqual(status["report"]["statistics"]["closed_count"], 3)

    def test_worker_failure_is_visible(self) -> None:
        """An unexpected worker failure cannot publish a partial report."""
        with patch.object(local, "_PORTS", [1]), patch.object(
            local.PortScanner, "scan_port", side_effect=OSError("test failure")
        ), self.assertLogs(local.__name__, level="ERROR"):
            self.job.start()
            status = self.finish()
        self.assertEqual(status["state"], "failed")
        self.assertIsNone(status["report"])

    def test_two_real_local_ports(self) -> None:
        """Compare a listener and a reserved non-listening port on loopback."""
        with socket.socket() as listener, socket.socket() as reserved:
            listener.bind(("127.0.0.1", 0))
            reserved.bind(("127.0.0.1", 0))
            listener.listen()
            ports = [listener.getsockname()[1], reserved.getsockname()[1]]
            with patch.object(local, "_PORTS", ports):
                before = datetime.now()
                self.assertTrue(self.job.start())
                status = self.finish()
                after = datetime.now()
        self.assertEqual(status["state"], "completed")
        self.assertEqual(status["completed"], status["total"])
        report = status["report"]
        metadata = report["scan_metadata"]
        self.assertEqual(metadata["target_ip"], "127.0.0.1")
        self.assertFalse(metadata.get("is_demo"))
        timestamp = datetime.fromisoformat(metadata["scan_timestamp"])
        self.assertTrue(before <= timestamp <= after)
        self.assertEqual(report["statistics"]["total_scanned"], 2)
        self.assertEqual(report["statistics"]["open_ports_list"], [ports[0]])
        self.assertEqual(report["statistics"]["closed_count"], 1)
        self.assertEqual(report["open_ports_details"][0]["port"], ports[0])

    def test_quick_profile_scans_only_curated_ports(self) -> None:
        """A quick run uses its curated list and reports its selected profile."""
        ports = (80, 443, 3389)
        with patch.object(local, "_QUICK_PORTS", ports), patch(
            "portscanner.scanner._LOCAL_WORKERS", 1
        ), patch("portscanner.scanner.socket.socket") as create:
            create.return_value.connect_ex.return_value = errno.ECONNREFUSED
            self.assertTrue(self.job.start("quick"))
            self.assertEqual(self.job.status()["profile"], "quick")
            self.assertEqual(self.job.status()["total"], len(ports))
            status = self.finish()

        self.assertEqual(status["state"], "completed")
        self.assertEqual(status["completed"], len(ports))
        self.assertEqual(status["report"]["statistics"]["total_scanned"], len(ports))
        self.assertEqual(status["report"]["scan_metadata"]["scan_profile"], "quick")

    def test_unknown_profile_is_rejected(self) -> None:
        """Only the fixed quick and full scan profiles are accepted."""
        with self.assertRaises(ValueError):
            self.job.start("custom")
