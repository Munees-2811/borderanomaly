"""Local development server for the Python serverless functions in /api.

Serves every api/<name>.py handler at http://127.0.0.1:5328/api/<name> so `next dev`
can proxy /api/* to it. On Vercel the same files are deployed as serverless functions
and this script is unused.
"""

from __future__ import annotations

import importlib.util
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API_DIR = os.path.join(ROOT, "api")
PORT = int(os.environ.get("ANALYSIS_API_PORT", "5328"))


def load_handlers() -> dict[str, type[BaseHTTPRequestHandler]]:
    handlers: dict[str, type[BaseHTTPRequestHandler]] = {}
    for filename in sorted(os.listdir(API_DIR)):
        if not filename.endswith(".py") or filename.startswith("_"):
            continue
        name = filename[:-3]
        spec = importlib.util.spec_from_file_location(f"api_{name}", os.path.join(API_DIR, filename))
        if spec is None or spec.loader is None:
            raise RuntimeError(f"Cannot load {filename}")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        handlers[f"/api/{name}"] = module.handler
    return handlers


HANDLERS = load_handlers()


class Router(BaseHTTPRequestHandler):
    """Parses the request line, then hands the request to the matching function handler."""

    def _route(self, method: str) -> None:
        target = HANDLERS.get(urlsplit(self.path).path.rstrip("/"))
        if target is None or not hasattr(target, f"do_{method}"):
            self.send_error(404, "Unknown API route")
            return
        # Both classes share BaseHTTPRequestHandler's layout, so the parsed request
        # state carries over and the function's own helpers become available.
        self.__class__ = target
        getattr(self, f"do_{method}")()

    def do_GET(self) -> None:  # noqa: N802
        self._route("GET")

    def do_POST(self) -> None:  # noqa: N802
        self._route("POST")

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        return


def main() -> None:
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Router)
    print(f"Python API listening on http://127.0.0.1:{PORT} -> {', '.join(HANDLERS)}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
