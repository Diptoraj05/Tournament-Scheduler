"""Database-free persistent JSON storage for the FastAPI HTTP bridge.

Stores tournaments (metadata, participants, rules, fixtures, results, standings)
and per-tournament scheduling workspaces in a single atomic JSON file on disk.
Recovers safely from missing, empty, or corrupted storage files.
"""

from __future__ import annotations

import json
import logging
import os
import tempfile
import threading
import time
from copy import deepcopy
from pathlib import Path
from typing import Any, Dict, List, Optional

logger = logging.getLogger("api_bridge.storage")

DEFAULT_STORE_PATH = Path(__file__).resolve().parent / "data" / "tournaments_store.json"


def resolve_store_path(explicit_path: Optional[Path | str] = None) -> Path:
    """Resolve storage JSON file path from argument, environment, or default."""
    if explicit_path is not None:
        return Path(explicit_path)
    env_path = os.environ.get("TOURNAMENT_STORE_PATH", "").strip()
    if env_path:
        return Path(env_path)
    return DEFAULT_STORE_PATH


class PersistentTournamentStore:
    """Thread-safe JSON file store with atomic writes and corruption recovery."""

    SCHEMA_VERSION = 1

    def __init__(self, storage_path: Optional[Path | str] = None) -> None:
        self._lock = threading.RLock()
        self._path = resolve_store_path(storage_path)
        self._tournaments: Dict[int, Dict[str, Any]] = {}
        self._schedules: Dict[int, Dict[str, Any]] = {}
        self._next_id = 1
        self._recovered_from_corruption = False
        self._warning: Optional[str] = None
        self._load_from_disk()

    @property
    def path(self) -> Path:
        return self._path

    def _reset_empty(self) -> None:
        self._tournaments = {}
        self._schedules = {}
        self._next_id = 1

    def _quarantine_corrupt_file(self, reason: str) -> None:
        self._recovered_from_corruption = True
        self._warning = reason
        if not self._path.is_file():
            return
        stamp = int(time.time())
        quarantine = self._path.with_name(f"{self._path.stem}.corrupt.{stamp}{self._path.suffix}")
        try:
            os.replace(self._path, quarantine)
            logger.warning("Quarantined corrupt store file to %s (%s)", quarantine, reason)
        except OSError as exc:
            logger.warning("Failed quarantining corrupt store file (%s): %s", reason, exc)

    def _load_from_disk(self) -> None:
        with self._lock:
            self._reset_empty()
            if not self._path.exists():
                return

            try:
                raw_text = self._path.read_text(encoding="utf-8")
            except OSError as exc:
                self._warning = f"Could not read storage file '{self._path}': {exc}"
                logger.warning(self._warning)
                return

            if not raw_text.strip():
                self._quarantine_corrupt_file("Storage file was empty; initialized clean store.")
                return

            try:
                data = json.loads(raw_text)
            except json.JSONDecodeError as exc:
                self._quarantine_corrupt_file(
                    f"Corrupted JSON in '{self._path.name}': {exc}"
                )
                return

            if not isinstance(data, dict):
                self._quarantine_corrupt_file("Invalid root JSON type in storage file; expected object.")
                return

            raw_tournaments = data.get("tournaments", {})
            raw_schedules = data.get("schedules", {})
            if not isinstance(raw_tournaments, dict) or not isinstance(raw_schedules, dict):
                self._quarantine_corrupt_file("Malformed 'tournaments' or 'schedules' mapping in storage file.")
                return

            max_id = 0
            for raw_id, item in raw_tournaments.items():
                if not isinstance(item, dict) or "rules" not in item or "name" not in item:
                    logger.warning("Skipping malformed tournament entry id=%s during load.", raw_id)
                    continue
                try:
                    tid = int(item.get("tournamentId", raw_id))
                except (TypeError, ValueError):
                    logger.warning("Skipping tournament entry with non-integer id=%s.", raw_id)
                    continue
                normalized = deepcopy(item)
                normalized["tournamentId"] = tid
                self._tournaments[tid] = normalized
                max_id = max(max_id, tid)

            for raw_id, ws in raw_schedules.items():
                if not isinstance(ws, dict):
                    continue
                try:
                    tid = int(raw_id)
                except (TypeError, ValueError):
                    continue
                if tid in self._tournaments:
                    self._schedules[tid] = deepcopy(ws)

            declared_next = data.get("nextTournamentId", 1)
            try:
                declared_next_int = int(declared_next)
            except (TypeError, ValueError):
                declared_next_int = 1
            self._next_id = max(1, max_id + 1, declared_next_int)
            logger.info(
                "Loaded %d tournament(s) and %d schedule(s) from %s",
                len(self._tournaments),
                len(self._schedules),
                self._path,
            )

    def _flush_to_disk(self) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "schemaVersion": self.SCHEMA_VERSION,
            "nextTournamentId": self._next_id,
            "tournaments": {str(k): self._tournaments[k] for k in sorted(self._tournaments.keys())},
            "schedules": {str(k): self._schedules[k] for k in sorted(self._schedules.keys())},
        }
        serialized = json.dumps(payload, indent=2)

        tmp_path: Optional[str] = None
        try:
            with tempfile.NamedTemporaryFile(
                mode="w",
                encoding="utf-8",
                dir=str(self._path.parent),
                prefix=f".{self._path.stem}_",
                suffix=".tmp",
                delete=False,
            ) as tmp_file:
                tmp_path = tmp_file.name
                tmp_file.write(serialized)
                tmp_file.flush()
                os.fsync(tmp_file.fileno())
            os.replace(tmp_path, self._path)
            tmp_path = None
        finally:
            if tmp_path is not None and os.path.exists(tmp_path):
                try:
                    os.unlink(tmp_path)
                except OSError:
                    pass

    # ------------------------------------------------------------------
    # Tournament Operations
    # ------------------------------------------------------------------

    def list_all(self) -> List[Dict[str, Any]]:
        with self._lock:
            return [deepcopy(self._tournaments[k]) for k in sorted(self._tournaments.keys())]

    def create(self, tournament: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            tid = self._next_id
            while tid in self._tournaments:
                tid += 1
            self._next_id = tid + 1
            stored = deepcopy(tournament)
            stored["tournamentId"] = tid
            self._tournaments[tid] = stored
            self._flush_to_disk()
            return deepcopy(stored)

    def exists(self, tournament_id: int) -> bool:
        with self._lock:
            return tournament_id in self._tournaments

    def get(self, tournament_id: int) -> Optional[Dict[str, Any]]:
        with self._lock:
            found = self._tournaments.get(tournament_id)
            return deepcopy(found) if found is not None else None

    def upsert(self, tournament: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            tid = int(tournament["tournamentId"])
            self._next_id = max(self._next_id, tid + 1)
            stored = deepcopy(tournament)
            stored["tournamentId"] = tid
            self._tournaments[tid] = stored
            self._flush_to_disk()
            return deepcopy(stored)

    def sync_if_present(
        self,
        tournament: Dict[str, Any],
        *,
        clear_schedule_result: bool = False,
        completed_match_id: Optional[int] = None,
    ) -> None:
        tid = tournament.get("tournamentId")
        if tid is None:
            return
        with self._lock:
            tid_int = int(tid)
            if tid_int not in self._tournaments:
                return
            self._tournaments[tid_int] = deepcopy(tournament)
            ws = self._schedules.get(tid_int)
            if ws is not None:
                if clear_schedule_result and ws.get("scheduleResult") is not None:
                    ws = {**ws, "scheduleResult": None}
                    self._schedules[tid_int] = ws
                elif completed_match_id is not None and isinstance(ws.get("scheduleResult"), dict):
                    sr = ws["scheduleResult"]
                    matches = sr.get("scheduledMatches")
                    if isinstance(matches, list):
                        sr["scheduledMatches"] = [
                            {**sm, "status": "COMPLETED"}
                            if sm.get("matchId") == completed_match_id
                            else sm
                            for sm in matches
                        ]
            self._flush_to_disk()

    def delete(self, tournament_id: int) -> bool:
        with self._lock:
            if tournament_id not in self._tournaments:
                return False
            self._tournaments.pop(tournament_id, None)
            self._schedules.pop(tournament_id, None)
            self._flush_to_disk()
            return True

    # ------------------------------------------------------------------
    # Scheduling Workspace Persistence
    # ------------------------------------------------------------------

    def list_schedules(self) -> Dict[str, Dict[str, Any]]:
        with self._lock:
            return {str(k): deepcopy(v) for k, v in self._schedules.items()}

    def get_schedule(self, tournament_id: int) -> Optional[Dict[str, Any]]:
        with self._lock:
            ws = self._schedules.get(tournament_id)
            return deepcopy(ws) if ws is not None else None

    def save_schedule(self, tournament_id: int, workspace: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            stored = deepcopy(workspace)
            self._schedules[int(tournament_id)] = stored
            self._flush_to_disk()
            return deepcopy(stored)

    def clear(self) -> None:
        with self._lock:
            self._reset_empty()
            self._recovered_from_corruption = False
            self._warning = None
            self._flush_to_disk()

    def get_health_info(self) -> Dict[str, Any]:
        with self._lock:
            return {
                "type": "json-file",
                "path": str(self._path),
                "exists": self._path.is_file(),
                "tournamentCount": len(self._tournaments),
                "scheduleWorkspaceCount": len(self._schedules),
                "recoveredFromCorruption": self._recovered_from_corruption,
                "warning": self._warning,
            }
