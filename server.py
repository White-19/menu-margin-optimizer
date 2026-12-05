"""Python HTTP server for Café Menu & Margin Matrix Optimizer."""

from __future__ import annotations

import json
import mimetypes
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from app.db import init_database
from app.router import dispatch_api_request

CLIENT_DIST = Path(__file__).resolve().parent / "client" / "dist"


def make_handler(conn):
    class MenuMatrixHandler(BaseHTTPRequestHandler):
        def _send_cors(self):
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")

        def _send_json(self, status: int, data: dict):
            raw = json.dumps(data).encode("utf-8")
            self.send_response(status)
            self._send_cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def _read_json_body(self) -> dict:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0:
                return {}
            raw = self.rfile.read(length)
            return json.loads(raw.decode("utf-8"))

        def _handle_api(self, method: str):
            parsed = urlparse(self.path)
            if parsed.path.startswith("/api"):
                try:
                    body = self._read_json_body() if method in ("POST", "PATCH") else {}
                except json.JSONDecodeError:
                    return self._send_json(400, {"error": "Invalid JSON body."})
                status, data = dispatch_api_request(conn, method, parsed.path, parsed.query, body)
                return self._send_json(status, data)
            return self._send_json(404, {"error": "Not found."})

        def do_OPTIONS(self):
            self.send_response(204)
            self._send_cors()
            self.end_headers()

        def do_GET(self):
            parsed = urlparse(self.path)
            if parsed.path.startswith("/api"):
                return self._handle_api("GET")

            if not CLIENT_DIST.exists():
                return self._send_json(503, {"error": "Frontend build not found. Run `npm run build`."})

            rel_path = parsed.path.lstrip("/") or "index.html"
            candidate = (CLIENT_DIST / rel_path).resolve()
            if not str(candidate).startswith(str(CLIENT_DIST.resolve())) or not candidate.is_file():
                candidate = CLIENT_DIST / "index.html"

            content = candidate.read_bytes()
            mime, _ = mimetypes.guess_type(str(candidate))
            self.send_response(200)
            self.send_header("Content-Type", mime or "application/octet-stream")
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)

        def do_POST(self):
            return self._handle_api("POST")

        def do_PATCH(self):
            return self._handle_api("PATCH")

        def do_DELETE(self):
            return self._handle_api("DELETE")

        def log_message(self, format, *args):
            return

    return MenuMatrixHandler


def run_server(port: int | None = None, db_path: str | None = None):
    target_port = int(port or os.environ.get("PORT") or 3001)
    conn = init_database(db_path)
    server = ThreadingHTTPServer(("127.0.0.1", target_port), make_handler(conn))
    print(f"Menu Margin Optimizer (Python + SQLite) listening on http://localhost:{target_port}", flush=True)
    try:
        server.serve_forever()
    finally:
        server.server_close()
        conn.close()


if __name__ == "__main__":
    run_server()
