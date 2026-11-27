"""JSON serialization and deserialization utilities for the Tournament Scheduler."""

import json
from typing import List, Dict, Any
from python_engine.models.tournament import Tournament
from python_engine.models.round import Round
from python_engine.models.standing import Standing
from python_engine.models.match import Match


def tournament_to_json(tournament: Tournament, indent: int = 2) -> str:
    """Serialize a Tournament object to a JSON string."""
    return json.dumps(tournament.to_dict(), indent=indent)


def tournament_from_json(json_str: str) -> Tournament:
    """Deserialize a Tournament object from a JSON string."""
    data = json.loads(json_str)
    return Tournament.from_dict(data)


def save_tournament_to_file(tournament: Tournament, file_path: str, indent: int = 2) -> None:
    """Save a Tournament object to a JSON file."""
    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(tournament.to_dict(), f, indent=indent)


def load_tournament_from_file(file_path: str) -> Tournament:
    """Load a Tournament object from a JSON file."""
    with open(file_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    return Tournament.from_dict(data)


def rounds_to_json(rounds: List[Round], indent: int = 2) -> str:
    """Serialize a list of Round objects to a JSON string."""
    data = [r.to_dict() for r in rounds]
    return json.dumps(data, indent=indent)


def rounds_from_json(json_str: str) -> List[Round]:
    """Deserialize a list of Round objects from a JSON string."""
    data = json.loads(json_str)
    return [Round.from_dict(r) for r in data]


def standings_to_json(standings: List[Standing], indent: int = 2) -> str:
    """Serialize a list of Standing objects to a JSON string."""
    data = [s.to_dict() for s in standings]
    return json.dumps(data, indent=indent)


def standings_from_json(json_str: str) -> List[Standing]:
    """Deserialize a list of Standing objects from a JSON string."""
    data = json.loads(json_str)
    return [Standing.from_dict(s) for s in data]
