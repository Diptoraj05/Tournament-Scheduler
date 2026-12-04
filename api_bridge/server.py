"""Run the FastAPI HTTP bridge server on localhost."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import uvicorn

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from api_bridge.engine_runner import check_cpp_health, check_python_health
from api_bridge.storage import resolve_store_path


def main() -> None:
    host = os.environ.get("API_HOST", "127.0.0.1")
    port = int(os.environ.get("API_PORT", "8000"))

    cpp = check_cpp_health()
    py = check_python_health()
    store_path = resolve_store_path()
    print(f"[api_bridge] Starting FastAPI server at http://{host}:{port}")
    print(f"[api_bridge] JSON Store: {store_path}")
    print(f"[api_bridge] C++ CLI:    available={cpp['available']} ({cpp['binaryPath']})")
    print(f"[api_bridge] Python CLI: available={py['available']} ({py['scriptPath']})")

    uvicorn.run("api_bridge.app:app", host=host, port=port, log_level="info")


if __name__ == "__main__":
    main()
