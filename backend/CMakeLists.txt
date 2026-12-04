cmake_minimum_required(VERSION 3.20)

project(SmartSportsTournamentBackend)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# ---------------------------------------------------------------------------
# Main Application Executable
# ---------------------------------------------------------------------------
add_executable(SmartSportsTournament
    main.cpp
    src/TournamentEngine.cpp
    src/BadmintonMatch.cpp
    src/integration/PythonEngineBridge.cpp
)

target_include_directories(SmartSportsTournament PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/include
)

# ---------------------------------------------------------------------------
# C++ Integration Test Suite (excludes main.cpp to avoid duplicate main())
# ---------------------------------------------------------------------------
add_executable(BridgeTests
    tests/test_bridge.cpp
    src/TournamentEngine.cpp
    src/BadmintonMatch.cpp
    src/integration/PythonEngineBridge.cpp
)

target_include_directories(BridgeTests PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/include
)

# ---------------------------------------------------------------------------
# JSON CLI Executable (wraps native C++ TournamentEngine for HTTP bridge)
# ---------------------------------------------------------------------------
add_executable(TournamentEngineCli
    cli_json.cpp
    src/TournamentEngine.cpp
    src/BadmintonMatch.cpp
    src/integration/PythonEngineBridge.cpp
)

target_include_directories(TournamentEngineCli PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/include
)
