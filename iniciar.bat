@echo off
setlocal
pushd "%~dp0" || exit /b 1
where.exe python >nul 2>&1 || (
    echo Instala Python 3 y agregalo al PATH.
    popd
    pause
    exit /b 1
)
rem Run the Python section below using the project's existing interpreter.
python -c "exec(open('iniciar.bat', encoding='utf-8').read().rsplit(':python', 1)[1])" %*
set "result=%errorlevel%"
popd
if not "%result%"=="0" pause
exit /b %result%
:python
import ctypes as ct
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import time
from http.client import HTTPConnection, HTTPException
from pathlib import Path

URL = "http://127.0.0.1:5173"
API = "/api/assessment/"
HEADERS = {"Origin": URL, "X-Local-Viewer": "1"}
kernel = ct.WinDLL("kernel32", use_last_error=True)
kernel.CreateJobObjectW.restype = ct.c_void_p


def create_job():
    """Windows closes the entire server tree even if the console disappears."""
    job = ct.c_void_p(kernel.CreateJobObjectW(None, None))
    if not job:
        raise ct.WinError(ct.get_last_error())
    # JOBOBJECT_EXTENDED_LIMIT_INFORMATION: LimitFlags follows two LARGE_INTEGERs.
    info = ct.create_string_buffer(144 if ct.sizeof(ct.c_void_p) == 8 else 112)
    ct.c_ulong.from_buffer(info, 16).value = 0x2000  # KILL_ON_JOB_CLOSE
    if not kernel.SetInformationJobObject(job, 9, info, ct.sizeof(info)):
        raise ct.WinError(ct.get_last_error())
    return job


def launch(job, args, cwd):
    process = subprocess.Popen(args, cwd=cwd, stdin=subprocess.DEVNULL,
                               stdout=subprocess.DEVNULL,
                               creationflags=subprocess.CREATE_NEW_PROCESS_GROUP)
    if not kernel.AssignProcessToJobObject(job, ct.c_void_p(int(process._handle))):
        error = ct.get_last_error()
        process.kill()
        process.wait()
        raise ct.WinError(error)
    return process


def request(port, path, method="GET"):
    connection = HTTPConnection("127.0.0.1", port, timeout=1)
    try:
        connection.request(method, path, headers=HEADERS if port == 8765 else {})
        response = connection.getresponse()
        if response.status not in (200, 202):
            raise RuntimeError(f"Respuesta inesperada en {port}: HTTP {response.status}")
        return response.read()
    finally:
        connection.close()


def wait_ready(process, port, path, marker):
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline and process.poll() is None:
        try:
            if marker in request(port, path):
                print(f"[OK] Servicio disponible en 127.0.0.1:{port}", flush=True)
                return
        except (OSError, HTTPException):
            pass
        time.sleep(0.2)
    raise RuntimeError(f"No se pudo iniciar el servicio en el puerto {port}.")


def cancel_active():
    """Give in-flight checks time to finish before stopping Python."""
    deadline = time.monotonic() + 6
    while time.monotonic() < deadline:
        state = json.loads(request(8765, API + "status"))["state"]
        if state == "running":
            request(8765, API + "cancel", "POST")
        elif state != "cancelling":
            return
        time.sleep(0.2)


def main():
    print("PortScanner Pro - Inicio local")
    for command in ("node", "npm.cmd"):
        if not shutil.which(command):
            raise RuntimeError("Instala Node.js con npm y volve a intentarlo.")
    if not Path("web/node_modules/.bin/vite.cmd").is_file():
        raise RuntimeError("Faltan dependencias. Ejecuta: npm.cmd --prefix web ci")
    for port in (8765, 5173):
        with socket.socket() as probe:
            probe.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            try:
                probe.bind(("127.0.0.1", port))
            except OSError:
                raise RuntimeError(f"Puerto {port} no disponible. Revisa si ya hay otra instancia.")

    job = create_job()
    servers = []
    ready = False
    try:
        servers.append(launch(job, [sys.executable, "-m", "portscanner.local_server"], "."))
        wait_ready(servers[0], 8765, API + "status", b'"state"')
        ready = True
        servers.append(launch(job, ["cmd.exe", "/d", "/c", "npm.cmd", "run", "dev",
                                   "--", "--host", "127.0.0.1", "--port", "5173",
                                   "--strictPort"], "web"))
        wait_ready(servers[1], 5173, "/", b"/src/main.jsx")
        print("Visor disponible:", URL)
        if "--no-browser" not in sys.argv:
            os.startfile(URL)
        input("Presiona ENTER para detener ambos servicios...")
    finally:
        try:
            if ready and servers[0].poll() is None:
                cancel_active()
        finally:
            for process in reversed(servers):
                if process.poll() is None:
                    try:
                        process.send_signal(signal.CTRL_BREAK_EVENT)
                        process.wait(timeout=2)
                    except (OSError, subprocess.TimeoutExpired):
                        pass
            kernel.CloseHandle(job)


try:
    main()
except (KeyboardInterrupt, EOFError):
    pass
except (OSError, RuntimeError, HTTPException, ValueError) as error:
    sys.exit(f"Error: {error}")
