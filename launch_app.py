"""
Launcher standalone aplikasi desktop CORTIS-PRESS.
Menjalankan server HTTP lokal ringan dan membuka jendela aplikasi terpisah
(tanpa toolbar browser) di Microsoft Edge / Google Chrome.
"""

import functools
import http.server
import os
import shutil
import socket
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
PREFERRED_PORT = 8765


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def is_port_in_use(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(("127.0.0.1", port)) == 0


def find_free_port(start: int = PREFERRED_PORT) -> int:
    for p in range(start, start + 25):
        if not is_port_in_use(p):
            return p
    return 0


def find_app_browser():
    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ]
    for path in candidates:
        if Path(path).exists():
            return path
    return shutil.which("msedge") or shutil.which("chrome")


def main():
    port = PREFERRED_PORT if not is_port_in_use(PREFERRED_PORT) else find_free_port(PREFERRED_PORT + 1)
    handler = functools.partial(QuietHandler, directory=str(APP_DIR))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    actual_port = httpd.server_address[1]
    url = f"http://127.0.0.1:{actual_port}/"

    server_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    server_thread.start()

    browser = find_app_browser()
    if browser:
        profile_dir = Path(os.environ.get("LOCALAPPDATA", str(APP_DIR))) / "CortisPressAppProfile"
        profile_dir.mkdir(parents=True, exist_ok=True)
        proc = subprocess.Popen([
            browser,
            f"--app={url}",
            "--window-size=1280,820",
            f"--user-data-dir={profile_dir}",
            "--no-first-run",
            "--disable-extensions"
        ])
        proc.wait()
    else:
        webbrowser.open(url)
        try:
            server_thread.join()
        except KeyboardInterrupt:
            pass

    httpd.shutdown()


if __name__ == "__main__":
    main()
