cmake_minimum_required(VERSION 3.20)

project(SmartSportsTournamentBackend)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(SmartSportsTournament
    main.cpp
    src/TournamentEngine.cpp
    src/BadmintonMatch.cpp
)

target_include_directories(SmartSportsTournament PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/include
)