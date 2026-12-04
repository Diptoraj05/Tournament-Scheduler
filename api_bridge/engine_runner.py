"""Subprocess runners and engine routing for the C++ JSON CLI and Python engine CLI."""

from __future__ import annotations

import json
import logging
import os
import subprocess
import sys
import time
from pathlib import Path
from typing import Any, Dict, Literal, Optional, Tuple

logger = logging.getLogger("api_bridge.engine")

PROJECT_ROOT = Path(__file__).resolve().parent.parent
PYTHON_EXECUTABLE = sys.executable

CPP_NATIVE_FORMATS = {"SINGLE_ELIMINATION", "ROUND_ROBIN"}
PYTHON_CLI_FORMATS = {"DOUBLE_ELIMINATION", "SWISS", "GROUP_KNOCKOUT"}
ALL_SUPPORTED_FORMATS = CPP_NATIVE_FORMATS | PYTHON_CLI_FORMATS

EngineKind = Literal["cpp-native", "python-cli"]


def resolve_cpp_cli_path() -> Path:
    """Resolve path to the compiled JSON-capable C++ TournamentEngineCli binary."""
    env_path = os.environ.get("TOURNAMENT_CPP_CLI", "").strip()
    if env_path:
        return Path(env_path)

    candidates = [
        PROJECT_ROOT / "backend" / "build" / "TournamentEngineCli.exe",
        PROJECT_ROOT / "backend" / "build" / "Release" / "TournamentEngineCli.exe",
        PROJECT_ROOT / "backend" / "build" / "TournamentEngineCli",
    ]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return candidates[0]


def get_authoritative_engine(fmt: str) -> EngineKind:
    """Determine which engine owns the given tournament format."""
    if fmt in CPP_NATIVE_FORMATS:
        return "cpp-native"
    return "python-cli"


def tag_tournament_origin(tournament: Dict[str, Any], engine: EngineKind) -> Dict[str, Any]:
    """Attach honest origin metadata inside rules.customRules."""
    rules = dict(tournament.get("rules") or {})
    custom = dict(rules.get("customRules") or {})
    custom["fixtureOrigin"] = "fastapi-bridge"
    custom["authoritativeEngine"] = engine
    rules["customRules"] = custom
    return {**tournament, "rules": rules}


def _parse_cli_json(stdout: str, stderr: str, exit_code: int, label: str) -> Tuple[bool, Dict[str, Any]]:
    raw = (stdout or "").strip()
    if not raw:
        return False, {
            "success": False,
            "error": f"{label} produced empty output (exit code {exit_code})."
            + (f" STDERR: {stderr.strip()}" if stderr.strip() else ""),
            "code": "ENGINE_EMPTY_OUTPUT",
            "details": {"exitCode": exit_code, "stderr": stderr.strip()},
        }
    try:
        parsed = json.loads(raw)
        if not isinstance(parsed, dict):
            return False, {
                "success": False,
                "error": f"{label} returned non-object JSON.",
                "code": "ENGINE_INVALID_OUTPUT",
                "details": {},
            }
        return bool(parsed.get("success")), parsed
    except json.JSONDecodeError as exc:
        return False, {
            "success": False,
            "error": f"{label} returned invalid JSON: {exc}",
            "code": "ENGINE_INVALID_JSON",
            "details": {"stdout": raw[:500], "stderr": stderr.strip()[:500]},
        }


def run_python_cli(
    command: str,
    payload: Dict[str, Any],
    timeout: int = 30,
) -> Tuple[bool, Dict[str, Any], int]:
    """Execute python_engine/cli.py with JSON STDIN/STDOUT."""
    started = time.perf_counter()
    cmd = [PYTHON_EXECUTABLE, "-m", "python_engine.cli", command]
    try:
        proc = subprocess.run(
            cmd,
            input=json.dumps(payload),
            text=True,
            capture_output=True,
            cwd=str(PROJECT_ROOT),
            timeout=timeout,
        )
    except subprocess.TimeoutExpired:
        logger.error("python_engine.cli %s timed out after %ss", command, timeout)
        return (
            False,
            {
                "success": False,
                "error": f"Python engine command '{command}' timed out after {timeout}s.",
                "code": "ENGINE_TIMEOUT",
                "details": {},
            },
            504,
        )
    except Exception as exc:
        logger.exception("Failed launching python_engine.cli %s", command)
        return (
            False,
            {
                "success": False,
                "error": f"Failed to execute Python CLI: {exc}",
                "code": "PYTHON_CLI_ERROR",
                "details": {},
            },
            500,
        )

    elapsed_ms = (time.perf_counter() - started) * 1000
    ok, body = _parse_cli_json(proc.stdout, proc.stderr, proc.returncode, "python_engine.cli")
    logger.info(
        "python_engine.cli command=%s ok=%s rc=%s duration_ms=%.1f",
        command,
        ok,
        proc.returncode,
        elapsed_ms,
    )
    if ok:
        return True, body, 200

    code = str(body.get("code", "ENGINE_ERROR"))
    http_status = 404 if code == "MATCH_NOT_FOUND" else 400
    return False, body, http_status


def run_cpp_cli(
    command: str,
    payload: Dict[str, Any],
    timeout: int = 30,
) -> Tuple[bool, Dict[str, Any], int]:
    """Execute compiled C++ TournamentEngineCli binary with JSON STDIN/STDOUT."""
    cli_path = resolve_cpp_cli_path()
    if not cli_path.is_file():
        return (
            False,
            {
                "success": False,
                "error": (
                    f"Compiled C++ TournamentEngineCli binary not found at '{cli_path}'. "
                    "Build target TournamentEngineCli in backend/ first."
                ),
                "code": "CPP_ENGINE_UNAVAILABLE",
                "details": {"expectedPath": str(cli_path)},
            },
            503,
        )

    started = time.perf_counter()
    enriched = {**payload, "pythonExecutable": PYTHON_EXECUTABLE}
    try:
        proc = subprocess.run(
            [str(cli_path), command],
            input=json.dumps(enriched),
            text=True,
            capture_output=True,
            cwd=str(PROJECT_ROOT),
            timeout=timeout,
        )
    except subprocess.TimeoutExpired:
        logger.error("TournamentEngineCli %s timed out after %ss", command, timeout)
        return (
            False,
            {
                "success": False,
                "error": f"C++ engine command '{command}' timed out after {timeout}s.",
                "code": "ENGINE_TIMEOUT",
                "details": {},
            },
            504,
        )
    except Exception as exc:
        logger.exception("Failed executing TournamentEngineCli %s", command)
        return (
            False,
            {
                "success": False,
                "error": f"Failed to execute C++ CLI binary: {exc}",
                "code": "CPP_CLI_ERROR",
                "details": {},
            },
            500,
        )

    elapsed_ms = (time.perf_counter() - started) * 1000
    ok, body = _parse_cli_json(proc.stdout, proc.stderr, proc.returncode, "TournamentEngineCli")
    logger.info(
        "TournamentEngineCli command=%s ok=%s rc=%s duration_ms=%.1f",
        command,
        ok,
        proc.returncode,
        elapsed_ms,
    )
    if ok:
        return True, body, 200

    code = str(body.get("code", "CPP_ENGINE_ERROR"))
    http_status = 404 if code == "MATCH_NOT_FOUND" else 400
    return False, body, http_status


def check_cpp_health() -> Dict[str, Any]:
    """Inspect C++ CLI availability without mutating state."""
    cli_path = resolve_cpp_cli_path()
    available = cli_path.is_file()
    return {
        "available": available,
        "binaryPath": str(cli_path),
        "formats": sorted(CPP_NATIVE_FORMATS),
    }


def check_python_health() -> Dict[str, Any]:
    """Inspect Python engine CLI reachability."""
    cli_py = PROJECT_ROOT / "python_engine" / "cli.py"
    return {
        "available": cli_py.is_file(),
        "executable": PYTHON_EXECUTABLE,
        "scriptPath": str(cli_py),
        "formats": sorted(PYTHON_CLI_FORMATS),
    }
