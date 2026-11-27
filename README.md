# Tournament Scheduler

A high-performance, hybrid C++ and Python tournament management and match scheduling system.

The system combines the computational efficiency of native C++ algorithms with the extensibility and rule-processing flexibility of Python. C++ provides high-throughput execution for core elimination and round-robin tournaments, while Python manages complex multi-stage formats (Double Elimination, Swiss System), dynamic sport-specific scoring and tie-breaking validations, and constraint-based physical match scheduling.

---

## Architecture Overview

```
+-------------------------------------------------------------+
|                     Client Application                      |
+-------------------------------------------------------------+
                               |
                               v
+-------------------------------------------------------------+
|                  C++ Core Backend (Native)                  |
|                                                             |
|  - TournamentEngine (Authoritative Manager)                 |
|  - Native Formats: Single Elimination, Round Robin          |
|  - Data Models: Tournament, Match, Participant, Standing   |
|  - Native Sport: BadmintonMatch (authoritative C++)         |
+-------------------------------------------------------------+
                               |
                      PythonEngineBridge
            (Win32 CreateProcessW, Async Pipes,
             Timeout Safeguards, Transactional Rollback)
                               |
                               v  STDIN / STDOUT (JSON)
+-------------------------------------------------------------+
|                 Python Engine & CLI Interface               |
|                     (python_engine/cli.py)                  |
|                                                             |
|  - Delegated Formats:                                       |
|      * Double Elimination (WB, LB, Grand Final + Reset)     |
|      * Swiss System (Buchholz, Sonneborn-Berger, Byes)      |
|  - Sport Rules & Score Validation Engine:                   |
|      * Badminton, Football, Cricket, Tennis,                |
|        Table Tennis, Basketball, Hockey                     |
|  - Constraint-Based Match Scheduler:                        |
|      * Venues, Courts, Time Slots, Rest Periods,            |
|        Daily Match Limits, Maintenance Windows              |
+-------------------------------------------------------------+
```

---

## Division of Responsibilities

| Responsibility | Authoritative Engine | Rationale / Strategy |
| :--- | :--- | :--- |
| **Single Elimination** | **C++** | Native C++ implementation generates fixtures, resolves progression, and updates standings directly. |
| **Round Robin** | **C++** | Native C++ handles complete round-robin pairings and native standings computation. |
| **Double Elimination** | **Python** (via Bridge) | C++ delegates bracket generation, loser drop-downs, and grand-final resets to Python's topology engine. |
| **Swiss System** | **Python** (via Bridge) | C++ delegates round-by-round pairings, non-rematch enforcement, score groups, and tiebreakers (Buchholz, Sonneborn-Berger). |
| **Sport-Specific Scoring** | **Python** (via Bridge) | Generic registry supporting 7 distinct sports validates game/set/innings progression, sudden deaths, deuces, penalties, and super overs. |
| **Score Result Recording** | **C++ (Native formats)<br>Python (Delegated formats)** | For C++ formats, Python validates scores and returns evaluated winners; C++ updates brackets. For delegated formats, Python records progression transactionally. |
| **Physical Scheduling** | **Python** (via Bridge) | Assigns matches to venue courts and time slots honoring participant rest periods, operational windows, and court limits. |

---

## Inter-Process Communication & Bridge Architecture

The C++ backend communicates with the Python engine via `backend/src/integration/PythonEngineBridge.cpp` using a robust, deadlock-free inter-process design:

1. **Child-Process Execution (`CreateProcessW`)**:
   - Launches the Python CLI executable with non-inheritable parent pipe handles.
   - Sets `bInheritHandles = TRUE` with explicitly duplicated inheritable child endpoints to prevent descriptor leakage.
2. **Deadlock Prevention via Concurrency**:
   - Standard Win32 pipes have finite OS buffers (typically 4 KB). Writing a large JSON payload to STDIN before reading STDOUT/STDERR can cause both parent and child processes to block indefinitely.
   - The bridge solves this by **spawning concurrent reader threads for STDOUT and STDERR immediately** after process creation, *before* writing the request payload to STDIN.
3. **Stream Management & Termination**:
   - The request payload is transmitted via STDIN, followed by an immediate handle close to signal `EOF`.
   - The parent monitors process execution with `WaitForSingleObject` and a configurable timeout (default: 30,000 ms).
   - If a timeout occurs, `TerminateProcess` terminates the child process and frees all system handles.
4. **Transactional State Rollback**:
   - C++ `Tournament` state modifications are transactional. Fixtures and standings are only updated after the subprocess completes with exit code 0, succeeds in parsing, and returns `success: true`.

---

## Supported Sports and Scoring Rules

The system includes a decoupled sport registry (`python_engine/sports/registry.py`) providing validation and result interpretation:

1. **Badminton**: Best-of-3 games, first to 21 (win by 2), capped at 30 sudden death.
2. **Football**: Regulation 90 minutes. Supports draws in league formats, and extra time / penalty shootouts in knockouts.
3. **Cricket**: Limited overs innings. Evaluates runs and wickets, supports Super Over tie-breaks. Rejects impossible scores (>10 wickets).
4. **Tennis**: Best-of-3 or best-of-5 sets. Standard 6-game win-by-2, 7-point tie-break at 6-6, and match tie-breaks.
5. **Table Tennis**: Best-of-5 or best-of-7 games. First to 11 (win by 2), deuce extension with no point ceiling.
6. **Basketball**: 4 quarters of play. Draws disallowed; mandatory overtime until a decisive winner emerges.
7. **Hockey**: 4 quarters of 15 minutes. Supports regulation draws and 8-second penalty shootouts.

---

## Python CLI Reference

The Python engine CLI entrypoint is located at `python_engine/cli.py`.

```bash
python -m python_engine.cli <command>
```

All commands consume a single JSON payload from **STDIN** and write a structured JSON response to **STDOUT**. All diagnostics and logs are emitted to **STDERR**.

### Commands

| Command | Input Parameters | Output |
| :--- | :--- | :--- |
| `generate` | `format`, `participants`, `metadata` | Generated tournament matches and initial structure. |
| `generate-next-round` | `format`, `tournament` | Next round fixtures (Swiss system). |
| `validate-score` | `sport`, `scoreData`, `allowDraws` | Validation status, evaluated winner, loser, and draw state. |
| `record` | `format`, `tournament`, `matchId`, `scoreData`, `winnerId` | Updated tournament bracket and standings. |
| `standings` | `format`, `tournament` | Ordered tournament standings table. |
| `schedule` | `matches`, `venues`, `rules`, `sport` | Timetabled match slots, venue assignments, and conflict report. |

### Example CLI Interaction

#### Validate Score Request
```json
{
  "sport": "badminton",
  "scoreData": {
    "games": [
      {"player1Score": 21, "player2Score": 18},
      {"player1Score": 19, "player2Score": 21},
      {"player1Score": 22, "player2Score": 20}
    ]
  },
  "allowDraws": false
}
```

#### Validate Score Response
```json
{
  "success": true,
  "isValid": true,
  "winnerId": "1",
  "loserId": "2",
  "isDraw": false,
  "message": "Validation succeeded"
}
```

---

## Building and Testing

### Python Test Suite

The Python test suite covers unit, functional, CLI, and end-to-end integration tests:

```bash
python -m unittest discover -s tests -v
```

**Test Coverage Summary (100 Passing Tests):**
- `test_models_and_engine.py`: 8 tests (core data models, serialization, basic formats)
- `test_double_elimination.py`: 18 tests (WB, LB, byes, odd participant counts, reset finals)
- `test_swiss.py`: 14 tests (pairing logic, Buchholz, Sonneborn-Berger, byes, rematches)
- `test_sports.py`: 14 tests (scoring rules, deuces, super overs, ties, penalties)
- `test_scheduling.py`: 26 tests (venues, time slots, rest periods, operating hours, caps)
- `test_cli.py`: 17 tests (CLI subcommands, all 7 sports, error cases, working-dir independence)
- `test_integration.py`: 3 tests (end-to-end bridge simulation of DE, Swiss, and Scheduling)

### C++ Native Build

The C++ backend is structured with modern CMake (C++17):

#### Requirements
- CMake 3.16+
- C++17 compliant compiler (MSVC 2019+, GCC 9+, or Clang 10+)
- Python 3.8+ installed on system PATH

#### Compilation Steps
```bash
cd backend
mkdir build && cd build
cmake ..
cmake --build . --config Release
```

#### Running C++ Tests
```bash
./Release/BridgeTests
```

*(Note: In environments where native C++ compilers are not pre-installed on the system PATH, the Python test suite and CLI integration tests provide complete end-to-end verification of all data contracts and format workflows.)*
