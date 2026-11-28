"""Command-line interface for the Tournament Scheduler Python Engine.

Serves as the machine-readable communication bridge for C++ and external callers.
Reads a single JSON request from STDIN, writes exactly one JSON response to STDOUT,
and directs all diagnostics, logs, and warnings exclusively to STDERR.
"""

import sys
import json
import traceback
from pathlib import Path
from typing import Dict, Any

# Ensure project root is in sys.path regardless of execution directory
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from python_engine.models import (
    Tournament,
    Round,
    Match,
    Standing,
    TournamentFormat,
    MatchStatus,
)
from python_engine.tournament_engine import TournamentEngine
from python_engine.sports.registry import sport_registry
from python_engine.scheduling.venue import Venue
from python_engine.scheduling.scheduling_rules import SchedulingRules
from python_engine.scheduling.match_scheduler import MatchScheduler


def emit_success(data: Any) -> None:
    """Write machine-readable JSON success payload to stdout and exit 0."""
    response = {"success": True, "data": data}
    sys.stdout.write(json.dumps(response, indent=2))
    sys.stdout.write("\n")
    sys.stdout.flush()
    sys.exit(0)


def emit_error(message: str, code: str = "ERROR", details: Any = None, exit_code: int = 1) -> None:
    """Write machine-readable JSON error payload to stdout and exit with exit_code."""
    response = {
        "success": False,
        "error": str(message),
        "code": str(code),
        "details": details or {},
    }
    sys.stdout.write(json.dumps(response, indent=2))
    sys.stdout.write("\n")
    sys.stdout.flush()
    sys.exit(exit_code)


def log_diagnostic(msg: str) -> None:
    """Write diagnostic/debug information exclusively to stderr."""
    sys.stderr.write(f"[python_engine.cli] {msg}\n")
    sys.stderr.flush()


# ---------------------------------------------------------------------------
# Command Handlers
# ---------------------------------------------------------------------------

def handle_generate(payload: Dict[str, Any]) -> None:
    """Generate initial fixtures for a tournament."""
    raw_tournament = payload.get("tournament")
    if not raw_tournament:
        emit_error("Missing required 'tournament' object in payload.", "INVALID_INPUT")

    try:
        tournament = Tournament.from_dict(raw_tournament)
    except Exception as e:
        emit_error(f"Failed to deserialize tournament: {e}", "DESERIALIZATION_ERROR")

    engine = TournamentEngine()
    try:
        rounds = engine.generate_fixtures(tournament)
    except Exception as e:
        emit_error(f"Fixture generation failed: {e}", "GENERATION_ERROR")

    emit_success({
        "tournament": tournament.to_dict(),
        "rounds": [r.to_dict() for r in rounds],
    })


def handle_generate_next_round(payload: Dict[str, Any]) -> None:
    """Generate next round fixtures for incremental formats like Swiss."""
    raw_tournament = payload.get("tournament")
    if not raw_tournament:
        emit_error("Missing required 'tournament' object in payload.", "INVALID_INPUT")

    try:
        tournament = Tournament.from_dict(raw_tournament)
    except Exception as e:
        emit_error(f"Failed to deserialize tournament: {e}", "DESERIALIZATION_ERROR")

    engine = TournamentEngine()
    try:
        next_round = engine.generate_next_round(tournament)
    except Exception as e:
        emit_error(f"Failed to generate next round: {e}", "NEXT_ROUND_ERROR")

    if next_round is None:
        emit_success({
            "round": None,
            "tournament": tournament.to_dict(),
            "tournamentFinished": True,
        })
    else:
        emit_success({
            "round": next_round.to_dict(),
            "tournament": tournament.to_dict(),
            "tournamentFinished": False,
        })


def handle_validate_score(payload: Dict[str, Any]) -> None:
    """Validate a sport score payload and authoritatively evaluate the outcome."""
    sport_name = payload.get("sportName", payload.get("sport", ""))
    p1_id = payload.get("participant1Id", payload.get("p1", -1))
    p2_id = payload.get("participant2Id", payload.get("p2", -1))
    score_data = payload.get("scoreData", payload.get("score_data"))
    allow_draws = payload.get("allowDraws", payload.get("allow_draws", False))

    if not sport_name:
        emit_error("Missing required 'sportName'.", "INVALID_INPUT")
    if score_data is None:
        emit_error("Missing required 'scoreData'.", "INVALID_INPUT")

    if not sport_registry.has(sport_name):
        available = ", ".join(sport_registry.list_sports())
        emit_error(f"Unknown sport '{sport_name}'. Available: {available}", "UNKNOWN_SPORT")

    sport = sport_registry.get(sport_name)
    result = sport.validate_and_interpret_score(
        participant1_id=int(p1_id),
        participant2_id=int(p2_id),
        score_data=score_data,
        allow_draws=bool(allow_draws),
    )

    if not result.is_valid:
        emit_error(
            message=result.error_message or "Score validation failed.",
            code="SCORE_VALIDATION_FAILED",
            details=result.details,
        )

    emit_success({
        "isValid": True,
        "winnerId": result.winner_id,
        "loserId": result.loser_id,
        "isDraw": result.is_draw,
        "p1Score": result.p1_score,
        "p2Score": result.p2_score,
        "summary": result.summary,
        "details": result.details,
    })


def handle_record(payload: Dict[str, Any]) -> None:
    """Record match outcome and update tournament state.

    Whenever sport rules provide a definitive outcome from scoreData, that outcome
    authoritatively determines winnerId, loserId, and isDraw.
    """
    raw_tournament = payload.get("tournament")
    match_id = payload.get("matchId", payload.get("match_id"))
    supplied_winner = payload.get("winnerId", payload.get("winner_id", -1))
    supplied_loser = payload.get("loserId", payload.get("loser_id", -1))
    supplied_draw = payload.get("isDraw", payload.get("is_draw", False))
    score_data = payload.get("scoreData", payload.get("score_data"))

    if not raw_tournament:
        emit_error("Missing required 'tournament' object.", "INVALID_INPUT")
    if match_id is None:
        emit_error("Missing required 'matchId'.", "INVALID_INPUT")

    try:
        tournament = Tournament.from_dict(raw_tournament)
    except Exception as e:
        emit_error(f"Failed to deserialize tournament: {e}", "DESERIALIZATION_ERROR")

    # Locate match (searches both knockout rounds and group stage rounds)
    target_match = tournament.find_match_by_id(int(match_id))

    if target_match is None:
        emit_error(f"Match #{match_id} not found in tournament.", "MATCH_NOT_FOUND")

    winner_id = int(supplied_winner)
    loser_id = int(supplied_loser) if supplied_loser is not None else -1
    is_draw = bool(supplied_draw)

    # If scoreData is provided, authoritatively validate and interpret it
    if score_data:
        sport_name = tournament.sport
        if sport_registry.has(sport_name):
            sport = sport_registry.get(sport_name)
            is_group_match = any(
                r.find_match_by_id(int(match_id)) is not None
                for g in tournament.groups
                for r in g.rounds
            )
            if tournament.rules.format == TournamentFormat.GROUP_KNOCKOUT:
                allow_draws = is_group_match and sport.allows_draws_by_nature
            else:
                allow_draws = getattr(tournament.rules, "allow_draws", False)
                if hasattr(tournament.rules, "points_for_draw") and tournament.rules.points_for_draw > 0:
                    allow_draws = True

            val_result = sport.validate_and_interpret_score(
                participant1_id=target_match.participant1_id,
                participant2_id=target_match.participant2_id,
                score_data=score_data,
                allow_draws=allow_draws,
            )

            if not val_result.is_valid:
                emit_error(
                    message=val_result.error_message or "Score validation failed.",
                    code="SCORE_VALIDATION_FAILED",
                    details=val_result.details,
                )

            # Authoritatively enforce outcome determined by sport rules
            if val_result.is_draw:
                if not is_draw:
                    log_diagnostic(f"Overriding isDraw to True based on validated scoreData.")
                winner_id = -1
                loser_id = -1
                is_draw = True
            else:
                if winner_id != val_result.winner_id and val_result.winner_id != -1:
                    log_diagnostic(
                        f"Overriding winnerId {winner_id} -> {val_result.winner_id} based on validated scoreData."
                    )
                winner_id = val_result.winner_id
                loser_id = val_result.loser_id
                is_draw = False

    engine = TournamentEngine()
    try:
        ok = engine.record_result(
            tournament=tournament,
            match_id=int(match_id),
            winner_id=winner_id,
            loser_id=loser_id,
            is_draw=is_draw,
            score_data=score_data if score_data else None,
        )
    except Exception as e:
        emit_error(f"Engine failed to record result: {e}", "RECORD_ERROR")

    if not ok:
        emit_error(f"Could not record result for Match #{match_id}.", "RECORD_FAILED")

    emit_success({
        "recorded": True,
        "matchId": int(match_id),
        "winnerId": winner_id,
        "loserId": loser_id,
        "isDraw": is_draw,
        "tournament": tournament.to_dict(),
    })


def handle_standings(payload: Dict[str, Any]) -> None:
    """Calculate and retrieve sorted standings with tie-breakers."""
    raw_tournament = payload.get("tournament")
    if not raw_tournament:
        emit_error("Missing required 'tournament' object.", "INVALID_INPUT")

    try:
        tournament = Tournament.from_dict(raw_tournament)
    except Exception as e:
        emit_error(f"Failed to deserialize tournament: {e}", "DESERIALIZATION_ERROR")

    engine = TournamentEngine()
    try:
        # SINGLE_ELIMINATION and ROUND_ROBIN formats are managed natively in C++
        if tournament.rules.format in (TournamentFormat.SINGLE_ELIMINATION, TournamentFormat.ROUND_ROBIN):
            if not tournament.standings:
                emit_error(
                    f"Standings calculation for format '{tournament.rules.format.value}' is not supported in the Python engine; "
                    "standings must be supplied by the native C++ engine.",
                    "UNSUPPORTED_FORMAT",
                )
            # If standings were pre-calculated and supplied by C++, sort them using tournament rules
            engine.sort_standings(tournament)
        else:
            fmt = engine.get_format(tournament.rules.format)
            fmt.update_standings(tournament)
            engine.sort_standings(tournament)
    except KeyError as e:
        emit_error(
            f"No format algorithm registered for '{tournament.rules.format.value}'; "
            "standings must be supplied by the native C++ engine.",
            "UNSUPPORTED_FORMAT",
        )
    except Exception as e:
        emit_error(f"Failed to calculate standings: {e}", "STANDINGS_ERROR")

    emit_success({
        "standings": [s.to_dict() for s in tournament.standings],
        "tournament": tournament.to_dict(),
    })


def handle_schedule(payload: Dict[str, Any]) -> None:
    """Schedule tournament matches across venues and time slots."""
    raw_tournament = payload.get("tournament")
    raw_venues = payload.get("venues", [])
    raw_rules = payload.get("rules", payload.get("schedulingRules", {}))

    if not raw_tournament:
        emit_error("Missing required 'tournament' object.", "INVALID_INPUT")
    if not raw_venues:
        emit_error("Missing required 'venues' list.", "INVALID_INPUT")

    try:
        tournament = Tournament.from_dict(raw_tournament)
    except Exception as e:
        emit_error(f"Failed to deserialize tournament: {e}", "DESERIALIZATION_ERROR")

    try:
        venues = [Venue.from_dict(v) for v in raw_venues]
    except Exception as e:
        emit_error(f"Failed to deserialize venues: {e}", "DESERIALIZATION_ERROR")

    try:
        rules = SchedulingRules.from_dict(raw_rules) if raw_rules else SchedulingRules()
    except Exception as e:
        emit_error(f"Failed to deserialize scheduling rules: {e}", "DESERIALIZATION_ERROR")

    scheduler = MatchScheduler()
    try:
        result = scheduler.schedule(tournament, venues, rules)
    except Exception as e:
        emit_error(f"Match scheduling failed: {e}", "SCHEDULING_ERROR")

    emit_success({
        "scheduleResult": result.to_dict(),
    })


# ---------------------------------------------------------------------------
# CLI Entry Point
# ---------------------------------------------------------------------------

DISPATCH_MAP = {
    "generate": handle_generate,
    "generate-next-round": handle_generate_next_round,
    "validate-score": handle_validate_score,
    "record": handle_record,
    "standings": handle_standings,
    "schedule": handle_schedule,
}


def main():
    if len(sys.argv) < 2 or not sys.argv[1].strip():
        available = ", ".join(sorted(DISPATCH_MAP.keys()))
        emit_error(
            f"Usage: python -m python_engine.cli <command>\nAvailable commands: {available}",
            "NO_COMMAND",
        )

    command = sys.argv[1].strip().lower()
    if command not in DISPATCH_MAP:
        available = ", ".join(sorted(DISPATCH_MAP.keys()))
        emit_error(
            f"Unknown command '{command}'. Available: {available}",
            "UNKNOWN_COMMAND",
        )

    # Read JSON request payload strictly from STDIN
    try:
        raw_input = sys.stdin.read()
    except Exception as e:
        emit_error(f"Failed to read input from STDIN: {e}", "STDIN_READ_ERROR")

    if not raw_input or not raw_input.strip():
        emit_error("Empty request payload received on STDIN.", "EMPTY_INPUT")

    try:
        payload = json.loads(raw_input)
    except json.JSONDecodeError as e:
        emit_error(f"Invalid JSON payload on STDIN: {e}", "INVALID_JSON")

    if not isinstance(payload, dict):
        emit_error("JSON request payload must be an object.", "INVALID_JSON_ROOT")

    handler = DISPATCH_MAP[command]
    try:
        handler(payload)
    except Exception as e:
        tb = traceback.format_exc()
        sys.stderr.write(f"[python_engine.cli] Uncaught exception:\n{tb}\n")
        sys.stderr.flush()
        emit_error(f"Internal error executing '{command}': {e}", "INTERNAL_ERROR", exit_code=2)


if __name__ == "__main__":
    main()
