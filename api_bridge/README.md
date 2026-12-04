# Smart Sports Tournament Scheduler — FastAPI Bridge (`api_bridge`)

Lightweight stateless HTTP bridge connecting the React frontend (`frontend/`) to the native C++ `TournamentEngineCli` (`backend/cli_json.cpp`) and Python engine CLI (`python_engine/cli.py`).

## Persistent JSON Storage (No Database)

- Active tournaments, participants, rules, fixtures, results, standings, and scheduling workspaces are persisted atomically to `api_bridge/data/tournaments_store.json` (overridable via `TOURNAMENT_STORE_PATH`).
- Writes go to a temporary file in the same directory with `fsync`, followed by atomic `os.replace`, preventing partial-write corruption.
- Missing files start cleanly; empty or malformed JSON files are automatically quarantined (`*.corrupt.<timestamp>.json`) and replaced with a clean store without crashing server startup.

## Startup Workflow

### Option 1: Single Command (`start_dev.ps1`)
```powershell
.\start_dev.ps1
```
Starts FastAPI (`http://127.0.0.1:8000`), probes `/api/health`, starts Vite (`http://localhost:5173`), and handles clean `Ctrl+C` / exit shutdown of both processes.

### Option 2: Two Terminals
Terminal 1 (Repo root):
```powershell
python -m api_bridge.server
```
Terminal 2 (`frontend/`):
```powershell
npm run dev
```

In the web UI header, click **HTTP API** (or **Connect Live HTTP API** in the banner).

## Failure & Recovery Behavior

- **Backend Unavailable / Restart**: The frontend `TournamentContext` catches `BRIDGE_UNAVAILABLE`, clears stale remote session state, surfaces explicit diagnostics in `ModeBanner`, and polls `/api/health` every 5 seconds while disconnected so restarting the FastAPI server automatically reconnects and reloads saved tournaments and schedules.
- **Engine Parity Notes**:
  - `SINGLE_ELIMINATION` & `ROUND_ROBIN` route to `backend/build/TournamentEngineCli.exe` (C++ `TournamentEngine`, calling Python `validate-score` via `PythonEngineBridge` when `scoreData` is provided).
  - Native C++ `TournamentEngine::recordRoundRobinResult` rejects drawn matches (`DRAW_NOT_SUPPORTED`) and C++ `TournamentRules` rejects `BUCHHOLZ` / `SONNEBORN_BERGER` (`UNSUPPORTED_TIEBREAK`).
  - `SINGLE_ELIMINATION` rejects `/api/engine/standings` cleanly with `UNSUPPORTED_FORMAT`.
  - `DOUBLE_ELIMINATION`, `SWISS`, `GROUP_KNOCKOUT`, 7-sport score validation, and `MatchScheduler` route to `python_engine.cli`.
