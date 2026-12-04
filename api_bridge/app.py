"""Lightweight FastAPI HTTP server bridging the frontend to C++ and Python engines.

Database-free persistent JSON storage preserves tournaments, participants,
fixtures, results, standings, and scheduling workspaces across restarts.
All algorithmic operations delegate directly to `TournamentEngineCli` (C++) or
`python_engine.cli` (Python) without rewriting tournament logic.
"""

from __future__ import annotations

import logging
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from python_engine.sports.registry import sport_registry

from api_bridge.engine_runner import (
    ALL_SUPPORTED_FORMATS,
    CPP_NATIVE_FORMATS,
    check_cpp_health,
    check_python_health,
    get_authoritative_engine,
    run_cpp_cli,
    run_python_cli,
    tag_tournament_origin,
)
from api_bridge.storage import PersistentTournamentStore

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("api_bridge.app")


# ---------------------------------------------------------------------------
# Request Schemas
# ---------------------------------------------------------------------------


class TournamentRulesPayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    format: str = "SINGLE_ELIMINATION"
    matchFormat: str = "BEST_OF_3"
    pointsPerGame: int = 21
    winBy: int = 2
    maximumPoints: int = 30
    seedingMethod: str = "RANKING"
    byePolicy: str = "HIGHEST_SEEDS"
    restMinutes: int = 30
    matchDurationMinutes: int = 45
    tieBreakMethod: str = "POINT_DIFFERENCE"
    numberOfGroups: int = 0
    qualifiersPerGroup: int = 0
    swissRounds: int = 0
    allowGrandFinalReset: bool = True
    pointsForWin: float = 1.0
    pointsForDraw: float = 0.5
    pointsForLoss: float = 0.0
    customRules: Optional[Dict[str, Any]] = None


class CreateTournamentRequest(BaseModel):
    model_config = ConfigDict(extra="allow")

    name: str = Field(min_length=1)
    sport: str = Field(min_length=1)
    category: str = "Open"
    status: str = "DRAFT"
    rules: TournamentRulesPayload
    participants: List[Dict[str, Any]] = Field(default_factory=list)
    rounds: List[Dict[str, Any]] = Field(default_factory=list)
    standings: List[Dict[str, Any]] = Field(default_factory=list)
    groups: List[Dict[str, Any]] = Field(default_factory=list)


class UpdateTournamentRequest(CreateTournamentRequest):
    tournamentId: int


class TournamentContainerRequest(BaseModel):
    model_config = ConfigDict(extra="allow")

    tournament: Dict[str, Any]


class ValidateScoreRequestModel(BaseModel):
    model_config = ConfigDict(extra="allow")

    sportName: str = Field(min_length=1)
    participant1Id: int
    participant2Id: int
    scoreData: Dict[str, Any]
    allowDraws: bool = False


class RecordResultRequestModel(BaseModel):
    model_config = ConfigDict(extra="allow")

    tournament: Dict[str, Any]
    matchId: int
    winnerId: int = -1
    loserId: int = -1
    isDraw: bool = False
    scoreData: Optional[Dict[str, Any]] = None


class ScheduleRequestModel(BaseModel):
    model_config = ConfigDict(extra="allow")

    tournament: Dict[str, Any]
    venues: List[Dict[str, Any]]
    rules: Dict[str, Any]


class ScheduleWorkspacePayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    venues: List[Dict[str, Any]] = Field(default_factory=list)
    rules: Dict[str, Any] = Field(default_factory=dict)
    scheduleResult: Optional[Dict[str, Any]] = None
    lastUpdatedAt: Optional[str] = None


# ---------------------------------------------------------------------------
# Sport Registry Helper Metadata (mirrors Python sport_registry)
# ---------------------------------------------------------------------------

_SPORT_SUMMARIES: Dict[str, Dict[str, Any]] = {
    "Badminton": {
        "cppNativeSupport": True,
        "rulesSummary": "Best of 3 games, first to 21 pts (win by 2, sudden-death cap at 30).",
        "scoreContractSummary": "{ games: [{ score1, score2 }] }",
    },
    "Football": {
        "cppNativeSupport": False,
        "rulesSummary": "90m regulation; draws allowed in league/group/Swiss; extra time & penalties for knockouts.",
        "scoreContractSummary": "{ goals1, goals2, extra_time?, penalties? }",
    },
    "Cricket": {
        "cppNativeSupport": False,
        "rulesSummary": "Limited overs (T20 default, max 10 wickets); Super Over tie-break for knockouts.",
        "scoreContractSummary": "{ innings1: { runs, wickets, overs }, innings2: { ... }, super_over? }",
    },
    "Tennis": {
        "cppNativeSupport": False,
        "rulesSummary": "Best of 3 sets, 6 games win-by-2 or 7-6 tie-break.",
        "scoreContractSummary": "{ sets: [{ g1, g2 }] }",
    },
    "Table Tennis": {
        "cppNativeSupport": False,
        "rulesSummary": "Best of 5 games (first to 3), 11 points win-by-2 with uncapped deuce.",
        "scoreContractSummary": "{ games: [{ s1, s2 }] }",
    },
    "Basketball": {
        "cppNativeSupport": False,
        "rulesSummary": "4x10m quarters + halftime/timeouts; draws disallowed (overtime required).",
        "scoreContractSummary": "{ points1, points2 } or { quarters, overtimes? }",
    },
    "Hockey": {
        "cppNativeSupport": False,
        "rulesSummary": "4x15m periods; draws allowed in league/group/Swiss; overtime & shootout for knockouts.",
        "scoreContractSummary": "{ goals1, goals2, overtime?, shootout? }",
    },
}


def build_sports_catalog() -> List[Dict[str, Any]]:
    """Build live sports configuration list from Python's sport_registry."""
    result: List[Dict[str, Any]] = []
    for name in sport_registry.list_sports():
        sport = sport_registry.get(name)
        meta = _SPORT_SUMMARIES.get(sport.sport_name, {})
        result.append(
            {
                "sportName": sport.sport_name,
                "defaultMatchDurationMinutes": sport.default_match_duration_minutes,
                "defaultRestMinutes": sport.default_rest_minutes,
                "allowsDrawsByNature": sport.allows_draws_by_nature,
                "cppNativeSupport": meta.get("cppNativeSupport", False),
                "pythonEngineSupport": True,
                "rulesSummary": meta.get(
                    "rulesSummary", f"Standard {sport.sport_name} competition rules."
                ),
                "scoreContractSummary": meta.get("scoreContractSummary", "{}"),
            }
        )
    return result


# ---------------------------------------------------------------------------
# Validation & Diagnostic Helpers
# ---------------------------------------------------------------------------


def _error_response(status_code: int, error: str, code: str, details: Any = None) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "success": False,
            "error": error,
            "code": code,
            "details": details if isinstance(details, dict) else {},
        },
    )


def _find_match_in_tournament(tournament: Dict[str, Any], match_id: int) -> Optional[Dict[str, Any]]:
    for rnd in tournament.get("rounds") or []:
        for m in rnd.get("matches") or []:
            if m.get("matchId") == match_id:
                return m
    for grp in tournament.get("groups") or []:
        for rnd in grp.get("rounds") or []:
            for m in rnd.get("matches") or []:
                if m.get("matchId") == match_id:
                    return m
    return None


def _validate_tournament_metadata(payload: Dict[str, Any]) -> None:
    sport_name = str(payload.get("sport", "")).strip()
    if not sport_registry.has(sport_name):
        available = ", ".join(sport_registry.list_sports())
        raise HTTPException(
            status_code=400,
            detail={
                "error": f"Unknown sport '{sport_name}'. Available sports: {available}",
                "code": "UNKNOWN_SPORT",
            },
        )

    fmt = str((payload.get("rules") or {}).get("format", "")).strip()
    if fmt not in ALL_SUPPORTED_FORMATS:
        raise HTTPException(
            status_code=400,
            detail={
                "error": f"Unsupported tournament format '{fmt}'.",
                "code": "UNSUPPORTED_FORMAT",
            },
        )

    seen_ids = set()
    for p in payload.get("participants") or []:
        pid = p.get("id")
        if not isinstance(pid, int) or pid <= 0:
            raise HTTPException(
                status_code=400,
                detail={
                    "error": f"Invalid participant ID '{pid}'. Must be a positive integer.",
                    "code": "INVALID_PARTICIPANT",
                },
            )
        if pid in seen_ids:
            raise HTTPException(
                status_code=400,
                detail={
                    "error": f"Duplicate participant ID #{pid}.",
                    "code": "DUPLICATE_PARTICIPANT",
                },
            )
        seen_ids.add(pid)


# ---------------------------------------------------------------------------
# FastAPI App Factory
# ---------------------------------------------------------------------------


def create_app(storage_path: Optional[Path | str] = None) -> FastAPI:
    app = FastAPI(
        title="Smart Sports Tournament Scheduler Bridge API",
        description=(
            "Lightweight persistent JSON-backed HTTP bridge connecting the React "
            "frontend to native C++ and Python engines without a database."
        ),
        version="0.2.0",
    )

    store = PersistentTournamentStore(storage_path=storage_path)
    app.state.tournament_store = store

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(_req: Request, exc: RequestValidationError) -> JSONResponse:
        return _error_response(
            status_code=422,
            error="Invalid request payload.",
            code="VALIDATION_ERROR",
            details={"errors": exc.errors()},
        )

    @app.exception_handler(HTTPException)
    async def http_exception_handler(_req: Request, exc: HTTPException) -> JSONResponse:
        if isinstance(exc.detail, dict):
            return _error_response(
                status_code=exc.status_code,
                error=str(exc.detail.get("error", "Request failed.")),
                code=str(exc.detail.get("code", "HTTP_ERROR")),
                details=exc.detail.get("details"),
            )
        return _error_response(
            status_code=exc.status_code,
            error=str(exc.detail),
            code="HTTP_ERROR",
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_req: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error in api_bridge")
        return _error_response(
            status_code=500,
            error=f"Internal bridge error: {exc}",
            code="INTERNAL_BRIDGE_ERROR",
        )

    @app.get("/api/health")
    @app.get("/health")
    def health() -> Dict[str, Any]:
        cpp = check_cpp_health()
        py = check_python_health()
        storage_info = store.get_health_info()
        return {
            "success": True,
            "data": {
                "status": "ok" if (cpp["available"] and py["available"]) else "degraded",
                "mode": "fastapi-bridge",
                "cppEngine": cpp,
                "pythonEngine": py,
                "sportsCount": len(sport_registry.list_sports()),
                "formats": sorted(ALL_SUPPORTED_FORMATS),
                "storage": storage_info,
            },
        }

    @app.get("/api/sports")
    def list_sports() -> Dict[str, Any]:
        return {"success": True, "data": build_sports_catalog()}

    @app.get("/api/tournaments")
    def list_tournaments() -> Dict[str, Any]:
        return {"success": True, "data": store.list_all()}

    @app.post("/api/tournaments", status_code=201)
    def create_tournament(req: CreateTournamentRequest) -> Dict[str, Any]:
        raw = req.model_dump()
        _validate_tournament_metadata(raw)
        fmt = str(raw["rules"]["format"])
        canonical_sport = sport_registry.get(raw["sport"]).sport_name
        raw["sport"] = canonical_sport
        tagged = tag_tournament_origin(raw, get_authoritative_engine(fmt))
        created = store.create(tagged)
        logger.info(
            "Created tournament id=%s format=%s sport=%s routedEngine=%s",
            created["tournamentId"],
            fmt,
            canonical_sport,
            get_authoritative_engine(fmt),
        )
        return {"success": True, "data": created}

    @app.put("/api/tournaments/{tournament_id}")
    def update_tournament(tournament_id: int, req: UpdateTournamentRequest) -> Dict[str, Any]:
        raw = req.model_dump()
        if int(raw["tournamentId"]) != tournament_id:
            return JSONResponse(
                status_code=400,
                content={
                    "success": False,
                    "error": f"Path tournamentId ({tournament_id}) does not match body ({raw['tournamentId']}).",
                    "code": "ID_MISMATCH",
                    "details": {},
                },
            )
        _validate_tournament_metadata(raw)
        fmt = str(raw["rules"]["format"])
        raw["sport"] = sport_registry.get(raw["sport"]).sport_name
        tagged = tag_tournament_origin(raw, get_authoritative_engine(fmt))

        # Re-sort / recompute standings via authoritative engine if standings or group rounds exist
        has_standings_data = bool(tagged.get("standings")) or bool(
            fmt == "GROUP_KNOCKOUT" and tagged.get("groups")
        )
        if fmt != "SINGLE_ELIMINATION" and has_standings_data:
            runner = run_cpp_cli if fmt in CPP_NATIVE_FORMATS else run_python_cli
            ok, body, status = runner("standings", {"tournament": tagged})
            if not ok:
                return JSONResponse(
                    status_code=status,
                    content={
                        "success": False,
                        "error": str(body.get("error", "Tie-break/standings update rejected by engine.")),
                        "code": str(body.get("code", "STANDINGS_ERROR")),
                        "details": body.get("details") or {},
                    },
                )
            if isinstance(body.get("data"), dict) and body["data"].get("tournament"):
                tagged = tag_tournament_origin(
                    body["data"]["tournament"], get_authoritative_engine(fmt)
                )

        saved = store.upsert(tagged)
        return {"success": True, "data": saved}

    @app.delete("/api/tournaments/{tournament_id}")
    def delete_tournament(tournament_id: int) -> JSONResponse:
        if not store.delete(tournament_id):
            return _error_response(
                404,
                f"Tournament #{tournament_id} not found.",
                "TOURNAMENT_NOT_FOUND",
            )
        return JSONResponse(
            status_code=200,
            content={"success": True, "data": {"deleted": True, "tournamentId": tournament_id}},
        )

    @app.get("/api/schedules")
    def list_schedules() -> Dict[str, Any]:
        return {"success": True, "data": store.list_schedules()}

    @app.put("/api/tournaments/{tournament_id}/schedule")
    def save_schedule_workspace(tournament_id: int, req: ScheduleWorkspacePayload) -> JSONResponse:
        if not store.exists(tournament_id):
            return _error_response(
                404,
                f"Tournament #{tournament_id} not found; cannot save scheduling workspace.",
                "TOURNAMENT_NOT_FOUND",
            )
        ws = req.model_dump()
        if not ws.get("lastUpdatedAt"):
            ws["lastUpdatedAt"] = datetime.now(timezone.utc).isoformat()
        saved = store.save_schedule(tournament_id, ws)
        return JSONResponse(status_code=200, content={"success": True, "data": saved})

    @app.post("/api/engine/generate")
    def generate_fixtures(req: TournamentContainerRequest) -> JSONResponse:
        tournament = dict(req.tournament)
        _validate_tournament_metadata(tournament)
        fmt = str((tournament.get("rules") or {}).get("format", ""))
        engine_kind = get_authoritative_engine(fmt)

        if fmt in CPP_NATIVE_FORMATS:
            ok, body, status = run_cpp_cli("generate", {"tournament": tournament})
        else:
            ok, body, status = run_python_cli("generate", {"tournament": tournament})

        if not ok:
            return _error_response(
                status,
                str(body.get("error", "Fixture generation failed.")),
                str(body.get("code", "GENERATION_ERROR")),
                body.get("details"),
            )

        data = dict(body["data"])
        updated_t = tag_tournament_origin(data["tournament"], engine_kind)
        data["tournament"] = updated_t
        store.sync_if_present(updated_t, clear_schedule_result=True)
        return JSONResponse(status_code=200, content={"success": True, "data": data})

    @app.post("/api/engine/generate-next-round")
    def generate_next_round(req: TournamentContainerRequest) -> JSONResponse:
        tournament = dict(req.tournament)
        _validate_tournament_metadata(tournament)
        fmt = str((tournament.get("rules") or {}).get("format", ""))

        if fmt not in {"SWISS", "GROUP_KNOCKOUT"}:
            return _error_response(
                400,
                f"Incremental next-round generation is only supported for SWISS and GROUP_KNOCKOUT (got '{fmt}').",
                "UNSUPPORTED_FORMAT",
            )

        ok, body, status = run_python_cli("generate-next-round", {"tournament": tournament})
        if not ok:
            return _error_response(
                status,
                str(body.get("error", "Next round generation failed.")),
                str(body.get("code", "NEXT_ROUND_ERROR")),
                body.get("details"),
            )

        data = dict(body["data"])
        updated_t = tag_tournament_origin(data["tournament"], "python-cli")
        data["tournament"] = updated_t
        store.sync_if_present(updated_t)
        return JSONResponse(status_code=200, content={"success": True, "data": data})

    @app.post("/api/engine/validate-score")
    def validate_score(req: ValidateScoreRequestModel) -> JSONResponse:
        payload = req.model_dump()
        ok, body, status = run_python_cli("validate-score", payload)
        if not ok:
            return _error_response(
                status,
                str(body.get("error", "Score validation failed.")),
                str(body.get("code", "SCORE_VALIDATION_FAILED")),
                body.get("details"),
            )
        return JSONResponse(status_code=200, content={"success": True, "data": body["data"]})

    @app.post("/api/engine/record")
    def record_result(req: RecordResultRequestModel) -> JSONResponse:
        payload = req.model_dump(exclude_none=True)
        tournament = dict(payload["tournament"])
        _validate_tournament_metadata(tournament)
        fmt = str((tournament.get("rules") or {}).get("format", ""))
        engine_kind = get_authoritative_engine(fmt)
        match_id = int(payload["matchId"])
        score_data = payload.get("scoreData")

        if fmt in CPP_NATIVE_FORMATS:
            if fmt == "ROUND_ROBIN" and bool(payload.get("isDraw")):
                return _error_response(
                    400,
                    "Native C++ Round Robin (TournamentEngine::recordRoundRobinResult) does not support drawn matches.",
                    "DRAW_NOT_SUPPORTED",
                )

            ok, body, status = run_cpp_cli("record", payload)
            if not ok and body.get("code") == "RECORD_FAILED" and score_data:
                target_match = _find_match_in_tournament(tournament, match_id)
                if target_match:
                    val_ok, val_body, _ = run_python_cli(
                        "validate-score",
                        {
                            "sportName": tournament.get("sport", ""),
                            "participant1Id": target_match.get("participant1Id", -1),
                            "participant2Id": target_match.get("participant2Id", -1),
                            "scoreData": score_data,
                            "allowDraws": fmt == "ROUND_ROBIN",
                        },
                    )
                    if not val_ok:
                        return _error_response(
                            400,
                            str(val_body.get("error", body.get("error", "Score validation failed."))),
                            str(val_body.get("code", "SCORE_VALIDATION_FAILED")),
                            val_body.get("details"),
                        )
                    if fmt == "ROUND_ROBIN" and val_body.get("data", {}).get("isDraw"):
                        return _error_response(
                            400,
                            "Native C++ Round Robin (TournamentEngine::recordRoundRobinResult) does not support drawn matches, even for Football or Hockey.",
                            "DRAW_NOT_SUPPORTED",
                        )
        else:
            ok, body, status = run_python_cli("record", payload)

        if not ok:
            return _error_response(
                status,
                str(body.get("error", "Failed to record match result.")),
                str(body.get("code", "RECORD_FAILED")),
                body.get("details"),
            )

        data = dict(body["data"])
        updated_t = tag_tournament_origin(data["tournament"], engine_kind)
        data["tournament"] = updated_t
        store.sync_if_present(updated_t, completed_match_id=match_id)
        return JSONResponse(status_code=200, content={"success": True, "data": data})

    @app.post("/api/engine/standings")
    def get_standings(req: TournamentContainerRequest) -> JSONResponse:
        tournament = dict(req.tournament)
        _validate_tournament_metadata(tournament)
        fmt = str((tournament.get("rules") or {}).get("format", ""))
        engine_kind = get_authoritative_engine(fmt)

        if fmt in CPP_NATIVE_FORMATS:
            ok, body, status = run_cpp_cli("standings", {"tournament": tournament})
        else:
            ok, body, status = run_python_cli("standings", {"tournament": tournament})

        if not ok:
            return _error_response(
                status,
                str(body.get("error", "Standings calculation failed.")),
                str(body.get("code", "STANDINGS_ERROR")),
                body.get("details"),
            )

        data = dict(body["data"])
        updated_t = tag_tournament_origin(data["tournament"], engine_kind)
        data["tournament"] = updated_t
        store.sync_if_present(updated_t)
        return JSONResponse(status_code=200, content={"success": True, "data": data})

    @app.post("/api/engine/schedule")
    def schedule_matches(req: ScheduleRequestModel) -> JSONResponse:
        payload = req.model_dump()
        tournament = dict(payload["tournament"])
        _validate_tournament_metadata(tournament)

        ok, body, status = run_python_cli("schedule", payload)
        if not ok:
            return _error_response(
                status,
                str(body.get("error", "Match scheduling failed.")),
                str(body.get("code", "SCHEDULING_ERROR")),
                body.get("details"),
            )

        tid = tournament.get("tournamentId")
        if tid is not None and store.exists(int(tid)):
            store.save_schedule(
                int(tid),
                {
                    "venues": payload["venues"],
                    "rules": payload["rules"],
                    "scheduleResult": body["data"]["scheduleResult"],
                    "lastUpdatedAt": datetime.now(timezone.utc).isoformat(),
                },
            )

        return JSONResponse(status_code=200, content={"success": True, "data": body["data"]})

    return app


app = create_app()
