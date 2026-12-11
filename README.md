# PortScanner Pro - Security Automation Tool

[![Python Version](https://img.shields.io/badge/python-3.8%2B-blue.svg)](https://www.python.org/downloads/)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Code Style](https://img.shields.io/badge/code%20style-pep8-yellow.svg)](https://www.python.org/dev/peps/pep-0008/)

---

## Table of Contents
- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Installation](#installation)
- [Usage](#usage)
- [Examples](#examples)
- [Configuration](#configuration)
- [Output](#output)
- [Security Best Practices](#security-best-practices)
- [Roadmap](#roadmap)
- [Author](#author)

---

## Overview

**PortScanner Pro** is a professional-grade TCP port scanning tool written in Python. It identifies open ports on target systems, evaluates security risks, and generates structured JSON reports with actionable security alerts.

### Why This Tool Matters

In cybersecurity, reconnaissance is the first and most critical phase of any security assessment. Before an attacker can exploit a system, they must find open doors (ports). This tool automates that discovery process and helps security professionals:

- Identify exposed services before attackers do  
- Audit internal networks for compliance  
- Generate structured reports for documentation  
- Learn networking fundamentals through clean, documented code  

### Key Differentiators

Unlike simple port scanners, this tool:

- Prioritizes security with built-in risk assessment  
- Produces professional reports in JSON format  
- Follows clean architecture principles (separation of concerns)  
- Includes comprehensive documentation for learning  

---

## Features

| Feature | Description |
|--------|-------------|
| TCP Port Scanning | Scans specified ports with configurable timeouts |
| Risk Assessment | Identifies dangerous ports (FTP, Telnet, MySQL, RDP) |
| JSON Reports | Generates structured, timestamped reports |
| Console Alerts | Color-coded security alerts with recommendations |
| Configurable | External JSON configuration (no code changes needed) |
| Type Hints | Full type annotations for better code documentation |
| Error Handling | Robust exception handling for network failures |

---

## Architecture

This project follows clean architecture principles with clear separation of concerns:

```bash
PortScanner/
├── main.py                  # CLI entry point
├── portscanner/
│   ├── cli.py               # Arguments and command flow
│   ├── scanner.py           # TCP scanning and statistics
│   ├── reporter.py          # Alerts and JSON export
│   └── config.json          # Scan settings and alert rules
├── reports/                 # Locally generated JSON reports
├── tests/
├── web/                     # React report viewer
└── README.md
````

### Module Responsibilities

| Module | Responsibility | Knows About |
| --- | --- | --- |
| `main.py` | Starts the CLI in `portscanner.cli` | Package entry point |
| `portscanner/cli.py` | Parses arguments and coordinates a scan | Scanner and reporter |
| `portscanner/scanner.py` | TCP connections and port-state detection | Sockets, not reports |
| `portscanner/reporter.py` | JSON output and security alerts | Reports, not networking |
| `portscanner/config.json` | Stores scanner settings and alert rules | Pure data |

**This separation ensures:**

* Maintainability
* Testability
* Readability

---

## Installation

### Prerequisites

* Python 3.8 or higher
* Git (optional)

### Step-by-Step Setup

**1. Clone the repository**

```bash
git clone https://github.com/yourusername/portscanner-pro.git
cd portscanner-pro
```

**2. Verify Python installation**

```bash
python --version
```

**3. No additional dependencies required**

Uses only standard libraries:

* `socket`
* `json`
* `argparse`
* `logging`
* `datetime`

**4. Verify installation**

```bash
python main.py --help
```

---

## Usage

### Basic Syntax

```bash
python main.py <TARGET_IP> [OPTIONS]
```

### Command-Line Options

| Option          | Description                   | Example          |
| --------------- | ----------------------------- | ---------------- |
| `TARGET_IP`     | IP address to scan (required) | `192.168.1.1`    |
| `-p, --ports`   | Comma-separated ports         | `-p 22,80,443`   |
| `-t, --timeout` | Timeout in seconds            | `-t 2.0`         |
| `-o, --output`  | Output filename               | `-o report.json` |
| `--debug`       | Debug logging                 | `--debug`        |
| `-h, --help`    | Help menu                     | `-h`             |

### Quick Start Examples

```bash
# Scan common ports
python main.py 192.168.1.1

# Scan specific ports
python main.py 192.168.1.1 -p 22,80,443,3306

# Custom timeout
python main.py 192.168.1.1 -t 2.5

# Debug mode
python main.py 127.0.0.1 --debug
```

Reports are saved to `reports/` by default. Use `-o` to choose another path:

```bash
python main.py 127.0.0.1 -o my-report.json

# Custom output
python main.py 192.168.1.1 -o security_audit.json
```

---

## Examples

### Example 1: Scanning Localhost

```bash
$ python main.py 127.0.0.1

Target: 127.0.0.1
Scanning common ports: [21, 22, 23, 80, 443, 3306, 3389]
Timeout: 1.0 seconds

Scan completed. Open ports found: 2

Open ports found: [22, 80]

Report saved: scan_report_127_0_0_1_20260330_171530.json
```

---

### Example 2: Detecting Dangerous Ports

```bash
$ python main.py 192.168.1.100

SECURITY ALERTS - Risk Level: HIGH

PORT 21 - FTP
Risk: HIGH
Issue: FTP transmits credentials in plain text
Recommendation: Use SFTP or FTPS

PORT 3389 - RDP
Risk: HIGH
Issue: Remote Desktop exposed
Recommendation: Use VPN or enable NLA
```

---

## Configuration

All configuration is stored in `portscanner/config.json`.

### Default Configuration

```json
{
  "dangerous_ports": {
    "21": {
      "service": "FTP",
      "risk": "HIGH",
      "message": "FTP transmits credentials in plain text"
    },
    "23": {
      "service": "Telnet",
      "risk": "HIGH",
      "message": "Telnet is completely insecure"
    },
    "3306": {
      "service": "MySQL",
      "risk": "MEDIUM",
      "message": "Database exposed to network"
    }
  },
  "scan_settings": {
    "common_ports": [21, 22, 23, 80, 443, 3306, 3389],
    "default_timeout": 1.0
  }
}
```

---

## Output

### JSON Report Structure

```json
{
  "scan_metadata": {
    "target_ip": "192.168.1.1",
    "scan_timestamp": "2026-03-30T17:15:30",
    "scanner_version": "1.0.0"
  },
  "statistics": {
    "total_scanned": 7,
    "open_count": 2
  }
}
```

### Filename Convention

```
scan_report_<IP>_<YYYYMMDD_HHMMSS>.json
```

By default, generated reports are placed in the root-level `reports/` folder.
That folder is excluded from Git so local scan output is not committed.

### React Report Viewer

The viewer displays HIGH/ALTO, MEDIUM/MEDIO and LOW/BAJO as **Alto**,
**Medio** and **Bajo** in both the summary and alerts. Missing and unknown
levels (including CRITICAL) display as **Sin clasificar**. Export preserves
the original report values and alert order.

Select **Iniciar evaluación de demostración** to explore a bundled synthetic
report without scanning a device. The two recommendations are ordered manually
by priority. The viewer preserves the demo label when you download and reopen
the JSON through its `scan_metadata.is_demo` flag.

The web viewer lets you select a JSON report and displays its scan summary or
an error if the file is invalid. The report is read locally in the browser.
Select **Descargar reporte JSON** to save a formatted copy of a valid report.
The viewer suggests a name such as `scan_report_127_0_0_1_2026-12-11.json`
using the target IP and scan date. If unavailable, it uses the original
JSON filename when safe or `scan_report.json`.

```bash
cd web
npm install
npm run dev
```

Open the local URL printed by Vite, then select a report from `../reports/`.

---

## Security Best Practices

### Ethical Guidelines

| DO                   | DON'T                     |
| -------------------- | ------------------------- |
| Scan systems you own | Scan without permission   |
| Test your network    | Attack production systems |
| Use in CTF           | Unauthorized recon        |

### Legal Considerations

Unauthorized port scanning may violate laws and policies.

**Always obtain permission before scanning.**

---

## Roadmap

### Version 1.1

* Multi-threading
* IP range scanning
* Banner grabbing

### Version 2.0

* OS fingerprinting
* Vulnerability integration
* Web dashboard

---

## Author

**María Fernanda Quesada Vega**

* Cybersecurity Enthusiast
* Python Developer

---

## License

MIT License - see `LICENSE`

---

**Made with Python and Security in mind**

