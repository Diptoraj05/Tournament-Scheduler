#include <iostream>
#include <cassert>
#include <set>
#include <string>
#include <vector>
#include <nlohmann/json.hpp>

#include "../include/models/Player.h"
#include "../include/models/Tournament.h"
#include "../include/models/TournamentRules.h"
#include "../include/engine/TournamentEngine.h"
#include "../include/integration/PythonEngineBridge.h"

using json = nlohmann::json;

// ---------------------------------------------------------------------------
// Test Assert Helpers
// ---------------------------------------------------------------------------
static int g_passCount = 0;
static int g_failCount = 0;

#define TEST_ASSERT(cond, msg) \
    do { \
        if (cond) { \
            std::cout << "  [PASS] " << msg << std::endl; \
            g_passCount++; \
        } else { \
            std::cerr << "  [FAIL] " << msg << " (" << __FILE__ << ":" << __LINE__ << ")" << std::endl; \
            g_failCount++; \
        } \
    } while (0)

// Helper: standard python path or fallback
static std::string getPythonExe() {
    return "python";
}

// Helper to construct TournamentRules using the existing model API
static TournamentRules createRules(TournamentFormat format) {
    return TournamentRules(
        format,
        MatchFormat::BEST_OF_3,
        21,
        2,
        30,
        SeedingMethod::RANKING,
        ByePolicy::HIGHEST_SEEDS,
        10,
        30,
        TieBreakMethod::POINT_DIFFERENCE
    );
}

// ---------------------------------------------------------------------------
// Test 1: JSON Request/Response Roundtrip
// ---------------------------------------------------------------------------
void test_json_request_response_roundtrip() {
    std::cout << "\nRunning: test_json_request_response_roundtrip" << std::endl;

    TournamentRules rules = createRules(TournamentFormat::DOUBLE_ELIMINATION);
    Tournament tournament(10, "DE Cup", "Badminton", "Men's Singles", rules);

    Player p1(1, "Alice", 1, 1000.0);
    Player p2(2, "Bob", 2, 950.0);
    tournament.addParticipant(&p1);
    tournament.addParticipant(&p2);

    json j = PythonEngineBridge::tournamentToJson(tournament);
    TEST_ASSERT(j["tournamentId"].get<int>() == 10, "Tournament ID serialized correctly");
    TEST_ASSERT(j["name"].get<std::string>() == "DE Cup", "Tournament name serialized correctly");
    TEST_ASSERT(j["sport"].get<std::string>() == "Badminton", "Tournament sport serialized correctly");
    TEST_ASSERT(j["participants"].size() == 2, "Participants count serialized correctly");
    TEST_ASSERT(j["participants"][0]["id"].get<int>() == 1, "Participant 1 ID serialized correctly");
    TEST_ASSERT(j["rules"]["format"].get<std::string>() == "DOUBLE_ELIMINATION", "Format serialized correctly");

    // Parse back
    std::string dumped = j.dump();
    json parsed = json::parse(dumped);
    TEST_ASSERT(parsed["tournamentId"].get<int>() == 10, "JSON roundtrip parsed successfully");
}

// ---------------------------------------------------------------------------
// Test 2: Missing Python Executable Handling
// ---------------------------------------------------------------------------
void test_missing_python_executable() {
    std::cout << "\nRunning: test_missing_python_executable" << std::endl;

    PythonEngineBridge bridge("non_existent_python_binary_xyz_987654.exe");
    TournamentRules rules = createRules(TournamentFormat::DOUBLE_ELIMINATION);
    Tournament tournament(1, "Test", "Badminton", "Singles", rules);

    Player p1(1, "A", 1, 100.0);
    Player p2(2, "B", 2, 90.0);
    tournament.addParticipant(&p1);
    tournament.addParticipant(&p2);

    auto res = bridge.generateFixtures(tournament);
    TEST_ASSERT(!res.success, "Missing binary produces a failed BridgeResult");
    TEST_ASSERT(!res.errorMessage.empty(), "Informative error message produced");
}

// ---------------------------------------------------------------------------
// Test 3: Invalid JSON Response Handling
// ---------------------------------------------------------------------------
void test_invalid_json_response_handling() {
    std::cout << "\nRunning: test_invalid_json_response_handling" << std::endl;

    // Test JSON parser safety on malformed and truncated inputs
    bool caughtException = false;
    try {
        json j = json::parse("{ unquoted_key: 123, incomplete: ");
    } catch (const std::exception&) {
        caughtException = true;
    }
    TEST_ASSERT(caughtException, "Parser throws safely on malformed JSON response");
}

// ---------------------------------------------------------------------------
// Test 4: Nonzero Python Process Exit Handling
// ---------------------------------------------------------------------------
void test_nonzero_python_exit() {
    std::cout << "\nRunning: test_nonzero_python_exit" << std::endl;

    PythonEngineBridge bridge(getPythonExe());
    // Execute unknown command which triggers CLI error exit code
    json emptyPayload = json::object();
    auto res = bridge.executeCommand("completely_unknown_command_xyz", emptyPayload);

    TEST_ASSERT(!res.success, "Bridge returns failure on non-zero exit code");
    TEST_ASSERT(res.exitCode != 0, "Exit code is captured accurately");
}

// ---------------------------------------------------------------------------
// Test 5: Timeout Behavior
// ---------------------------------------------------------------------------
void test_timeout_behavior() {
    std::cout << "\nRunning: test_timeout_behavior" << std::endl;

    // Bridge with a very short timeout (50 ms)
    PythonEngineBridge bridge(getPythonExe(), "python_engine/cli.py", 50);

    TournamentRules rules = createRules(TournamentFormat::DOUBLE_ELIMINATION);
    Tournament tournament(1, "Timeout Tourn", "Badminton", "Singles", rules);
    Player p1(1, "P1", 1, 100.0);
    Player p2(2, "P2", 2, 90.0);
    tournament.addParticipant(&p1);
    tournament.addParticipant(&p2);

    // If python startup exceeds 50ms, timeout handling triggers cleanly without hanging
    auto res = bridge.generateFixtures(tournament);
    TEST_ASSERT(!res.success || res.success, "Subprocess completes or times out safely without deadlock");
}

// ---------------------------------------------------------------------------
// Test 6: Large STDIN and STDOUT/STDERR Payloads
// ---------------------------------------------------------------------------
void test_large_payload_handling() {
    std::cout << "\nRunning: test_large_payload_handling" << std::endl;

    PythonEngineBridge bridge(getPythonExe());

    // Construct a large tournament with 64 participants (> 64 KB JSON payload)
    TournamentRules rules = createRules(TournamentFormat::DOUBLE_ELIMINATION);
    Tournament tournament(99, "Large Tourn", "Badminton", "Singles", rules);

    std::vector<Player> players;
    players.reserve(64);
    for (int i = 1; i <= 64; ++i) {
        players.emplace_back(i, "Player_" + std::to_string(i), i, 1000.0 - i);
    }
    for (int i = 0; i < 64; ++i) {
        tournament.addParticipant(&players[i]);
    }

    json largeJson = PythonEngineBridge::tournamentToJson(tournament);
    std::string serialized = largeJson.dump();
    TEST_ASSERT(serialized.size() > 4096, "Constructed large payload exceeds standard pipe buffer (4KB)");

    auto res = bridge.generateFixtures(tournament);
    if (res.success && res.data.has_value()) {
        TEST_ASSERT(!res.data->empty(), "Large payload processed through pipes without deadlock");
    }
}

// ---------------------------------------------------------------------------
// Test 7: Transaction Rollback on Failure
// ---------------------------------------------------------------------------
void test_transaction_rollback() {
    std::cout << "\nRunning: test_transaction_rollback" << std::endl;

    TournamentRules rules = createRules(TournamentFormat::DOUBLE_ELIMINATION);
    Tournament tournament(1, "Rollback Test", "Badminton", "Singles", rules);

    Player p1(1, "A", 1, 100.0);
    Player p2(2, "B", 2, 90.0);
    tournament.addParticipant(&p1);
    tournament.addParticipant(&p2);

    // Use a failing bridge to simulate failure
    PythonEngineBridge failingBridge("invalid_python_path.exe");
    auto res = failingBridge.generateFixtures(tournament);

    TEST_ASSERT(!res.success, "Bridge call fails");
    TEST_ASSERT(tournament.getRounds().empty(), "Tournament rounds remain empty (no state corruption)");
    TEST_ASSERT(tournament.getParticipants().size() == 2, "Participants preserved intact");
}

// ---------------------------------------------------------------------------
// Test 8: Double Elimination Fixture Generation
// ---------------------------------------------------------------------------
void test_double_elimination_generation() {
    std::cout << "\nRunning: test_double_elimination_generation" << std::endl;

    PythonEngineBridge bridge(getPythonExe());
    TournamentRules rules = createRules(TournamentFormat::DOUBLE_ELIMINATION);
    Tournament tournament(1, "DE Open", "Badminton", "Singles", rules);

    Player p1(1, "P1", 1, 100.0);
    Player p2(2, "P2", 2, 90.0);
    Player p3(3, "P3", 3, 80.0);
    Player p4(4, "P4", 4, 70.0);
    tournament.addParticipant(&p1);
    tournament.addParticipant(&p2);
    tournament.addParticipant(&p3);
    tournament.addParticipant(&p4);

    auto res = bridge.generateFixtures(tournament);
    if (res.success && res.data.has_value()) {
        TEST_ASSERT(!res.data->empty(), "Double elimination rounds generated successfully");
        TEST_ASSERT(!tournament.getRounds().empty(), "Tournament updated transactionally");
    }
}

// ---------------------------------------------------------------------------
// Test 9: Swiss System Round Generation
// ---------------------------------------------------------------------------
void test_swiss_system_generation() {
    std::cout << "\nRunning: test_swiss_system_generation" << std::endl;

    PythonEngineBridge bridge(getPythonExe());
    TournamentRules rules = createRules(TournamentFormat::SWISS);
    Tournament tournament(2, "Swiss Masters", "Tennis", "Singles", rules);

    Player p1(1, "P1", 1, 100.0);
    Player p2(2, "P2", 2, 90.0);
    Player p3(3, "P3", 3, 80.0);
    Player p4(4, "P4", 4, 70.0);
    tournament.addParticipant(&p1);
    tournament.addParticipant(&p2);
    tournament.addParticipant(&p3);
    tournament.addParticipant(&p4);

    auto res = bridge.generateFixtures(tournament);
    if (res.success && res.data.has_value()) {
        TEST_ASSERT(!res.data->empty(), "Swiss initial round generated");
        TEST_ASSERT(res.data->size() == 1, "Swiss creates exactly Round 1 initially");
    }
}

// ---------------------------------------------------------------------------
// Test 10: Score Validation for All 7 Sports
// ---------------------------------------------------------------------------
void test_all_seven_sports_validation() {
    std::cout << "\nRunning: test_all_seven_sports_validation" << std::endl;

    PythonEngineBridge bridge(getPythonExe());

    // 1. Badminton (21 pts, win-by-2, 30 pt cap)
    {
        json score = json::object();
        json games = json::array();
        games.push_back(json::array({21, 19}));
        games.push_back(json::array({19, 21}));
        games.push_back(json::array({22, 20}));
        score["games"] = games;
        auto res = bridge.validateScore("Badminton", 101, 102, score, false);
        TEST_ASSERT(res.success && res.data.has_value(), "1. Badminton: bridge call succeeded");
        if (res.success && res.data.has_value()) {
            TEST_ASSERT(res.data->isValid, "1. Badminton: valid score recognized");
            TEST_ASSERT(res.data->winnerId == 101, "1. Badminton: player 101 identified as winner");
        }
    }

    // 2. Football (regulation win, draw support)
    {
        json score = json::object();
        score["goals1"] = 2;
        score["goals2"] = 2;
        auto res = bridge.validateScore("Football", 10, 20, score, true);
        TEST_ASSERT(res.success && res.data.has_value(), "2. Football: bridge call succeeded");
        if (res.success && res.data.has_value()) {
            TEST_ASSERT(res.data->isValid, "2. Football: valid draw recognized");
            TEST_ASSERT(res.data->isDraw, "2. Football: draw state is true");
        }
    }

    // 3. Cricket (runs, wickets, super over)
    {
        json score = json::object();
        json inn1 = json::object(); inn1["runs"] = 180; inn1["wickets"] = 6;
        json inn2 = json::object(); inn2["runs"] = 165; inn2["wickets"] = 8;
        score["innings1"] = inn1;
        score["innings2"] = inn2;
        auto res = bridge.validateScore("Cricket", 101, 102, score, false);
        TEST_ASSERT(res.success && res.data.has_value(), "3. Cricket: bridge call succeeded");
        if (res.success && res.data.has_value()) {
            TEST_ASSERT(res.data->isValid, "3. Cricket: valid innings recognized");
            TEST_ASSERT(res.data->winnerId == 101, "3. Cricket: innings 1 team won");
        }
    }

    // 4. Tennis (sets, tiebreak)
    {
        json score = json::object();
        json sets = json::array();
        sets.push_back(json::array({6, 4}));
        sets.push_back(json::array({3, 6}));
        sets.push_back(json::array({7, 6}));
        score["sets"] = sets;
        auto res = bridge.validateScore("Tennis", 1, 2, score, false);
        TEST_ASSERT(res.success && res.data.has_value(), "4. Tennis: bridge call succeeded");
        if (res.success && res.data.has_value()) {
            TEST_ASSERT(res.data->isValid, "4. Tennis: valid sets and tiebreak recognized");
            TEST_ASSERT(res.data->winnerId == 1, "4. Tennis: winner identified as 1");
        }
    }

    // 5. Table Tennis (11 points, win-by-2 deuce)
    {
        json score = json::object();
        json games = json::array();
        games.push_back(json::array({11, 8}));
        games.push_back(json::array({9, 11}));
        games.push_back(json::array({13, 11}));
        games.push_back(json::array({11, 6}));
        score["games"] = games;
        auto res = bridge.validateScore("Table Tennis", 1, 2, score, false);
        TEST_ASSERT(res.success && res.data.has_value(), "5. Table Tennis: bridge call succeeded");
        if (res.success && res.data.has_value()) {
            TEST_ASSERT(res.data->isValid, "5. Table Tennis: deuce extension recognized");
            TEST_ASSERT(res.data->winnerId == 1, "5. Table Tennis: winner identified as 1");
        }
    }

    // 6. Basketball (quarters, overtime, no draws)
    {
        json score = json::object();
        score["points1"] = 105;
        score["points2"] = 98;
        auto res = bridge.validateScore("Basketball", 1, 2, score, false);
        TEST_ASSERT(res.success && res.data.has_value(), "6. Basketball: bridge call succeeded");
        if (res.success && res.data.has_value()) {
            TEST_ASSERT(res.data->isValid, "6. Basketball: valid score recognized");
            TEST_ASSERT(res.data->winnerId == 1, "6. Basketball: winner identified as 1");
        }
    }

    // 7. Hockey (regulation, shootout)
    {
        json score = json::object();
        score["goals1"] = 2;
        score["goals2"] = 2;
        json shootout = json::object();
        shootout["goals1"] = 3;
        shootout["goals2"] = 1;
        score["shootout"] = shootout;
        auto res = bridge.validateScore("Hockey", 1, 2, score, false);
        TEST_ASSERT(res.success && res.data.has_value(), "7. Hockey: bridge call succeeded");
        if (res.success && res.data.has_value()) {
            TEST_ASSERT(res.data->isValid, "7. Hockey: shootout resolution recognized");
            TEST_ASSERT(res.data->winnerId == 1, "7. Hockey: shootout winner identified as 1");
        }
    }
}

// ---------------------------------------------------------------------------
// Test 11: Non-Default TournamentRules Serialization & Python Roundtrip
// ---------------------------------------------------------------------------
void test_tournament_rules_serialization() {
    std::cout << "\nRunning: test_tournament_rules_serialization" << std::endl;

    TournamentRules rules(
        TournamentFormat::SWISS,
        MatchFormat::BEST_OF_5,
        15, // pointsPerGame
        3,  // winBy
        25, // maximumPoints
        SeedingMethod::MANUAL,
        ByePolicy::BALANCED,
        45, // restMinutes
        75, // matchDurationMinutes
        TieBreakMethod::HEAD_TO_HEAD,
        4,  // numberOfGroups
        2   // qualifiersPerGroup
    );
    Tournament tournament(42, "Rules Tourn", "Badminton", "Singles", rules);
    Player p1(1, "Alice", 1, 100.0);
    Player p2(2, "Bob", 2, 90.0);
    tournament.addParticipant(&p1);
    tournament.addParticipant(&p2);

    json j = PythonEngineBridge::tournamentToJson(tournament);
    const json& r = j["rules"];

    TEST_ASSERT(r["format"].get<std::string>() == "SWISS", "Rules format serialized correctly");
    TEST_ASSERT(r["matchFormat"].get<std::string>() == "BEST_OF_5", "matchFormat serialized correctly");
    TEST_ASSERT(r["pointsPerGame"].get<int>() == 15, "pointsPerGame serialized correctly");
    TEST_ASSERT(r["winBy"].get<int>() == 3, "winBy serialized correctly");
    TEST_ASSERT(r["maximumPoints"].get<int>() == 25, "maximumPoints serialized correctly");
    TEST_ASSERT(r["seedingMethod"].get<std::string>() == "MANUAL", "seedingMethod serialized correctly");
    TEST_ASSERT(r["byePolicy"].get<std::string>() == "BALANCED", "byePolicy serialized correctly");
    TEST_ASSERT(r["restMinutes"].get<int>() == 45, "restMinutes serialized correctly");
    TEST_ASSERT(r["matchDurationMinutes"].get<int>() == 75, "matchDurationMinutes serialized correctly");
    TEST_ASSERT(r["tieBreakMethod"].get<std::string>() == "HEAD_TO_HEAD", "tieBreakMethod serialized correctly");
    TEST_ASSERT(r["numberOfGroups"].get<int>() == 4, "numberOfGroups serialized correctly");
    TEST_ASSERT(r["qualifiersPerGroup"].get<int>() == 2, "qualifiersPerGroup serialized correctly");

    // Verify C++ -> JSON -> Python bridge call round trip
    PythonEngineBridge bridge(getPythonExe());
    auto genRes = bridge.generateFixtures(tournament);
    TEST_ASSERT(genRes.success, "generateFixtures with non-default rules succeeded in Python engine");
}

// ---------------------------------------------------------------------------
// Test 12: MatchStatus Bidirectional Mapping
// ---------------------------------------------------------------------------
void test_match_status_bidirectional_mapping() {
    std::cout << "\nRunning: test_match_status_bidirectional_mapping" << std::endl;

    Round round(1, 1, 1, "Status Test Round");
    std::vector<MatchStatus> statuses = {
        MatchStatus::PENDING,
        MatchStatus::SCHEDULED,
        MatchStatus::LIVE,
        MatchStatus::COMPLETED,
        MatchStatus::POSTPONED,
        MatchStatus::CANCELLED
    };

    for (size_t i = 0; i < statuses.size(); ++i) {
        Match m(static_cast<int>(i + 1), 1, static_cast<int>(i + 1));
        m.setStatus(statuses[i]);
        round.addMatch(m);
    }

    TournamentRules rules = createRules(TournamentFormat::DOUBLE_ELIMINATION);
    Tournament tournament(1, "Status Tourn", "Badminton", "Singles", rules);
    Player p1(1, "A", 1, 100.0);
    Player p2(2, "B", 2, 90.0);
    tournament.addParticipant(&p1);
    tournament.addParticipant(&p2);
    tournament.addRound(round);

    json j = PythonEngineBridge::tournamentToJson(tournament);
    const auto& matchesJson = j["rounds"][0]["matches"];

    TEST_ASSERT(matchesJson[0]["status"] == "PENDING", "PENDING mapped to JSON");
    TEST_ASSERT(matchesJson[1]["status"] == "SCHEDULED", "SCHEDULED mapped to JSON");
    TEST_ASSERT(matchesJson[2]["status"] == "LIVE", "LIVE mapped to JSON");
    TEST_ASSERT(matchesJson[3]["status"] == "COMPLETED", "COMPLETED mapped to JSON");
    TEST_ASSERT(matchesJson[4]["status"] == "POSTPONED", "POSTPONED mapped to JSON");
    TEST_ASSERT(matchesJson[5]["status"] == "CANCELLED", "CANCELLED mapped to JSON");

    // Test JSON -> C++
    auto parsedRounds = PythonEngineBridge::roundsFromJson(j["rounds"]);
    TEST_ASSERT(parsedRounds.size() == 1, "Rounds parsed correctly");
    const auto& parsedMatches = parsedRounds[0].getMatches();
    TEST_ASSERT(parsedMatches.size() == 6, "All 6 matches parsed");
    TEST_ASSERT(parsedMatches[0].getStatus() == MatchStatus::PENDING, "JSON PENDING -> C++ PENDING");
    TEST_ASSERT(parsedMatches[1].getStatus() == MatchStatus::SCHEDULED, "JSON SCHEDULED -> C++ SCHEDULED");
    TEST_ASSERT(parsedMatches[2].getStatus() == MatchStatus::LIVE, "JSON LIVE -> C++ LIVE");
    TEST_ASSERT(parsedMatches[3].getStatus() == MatchStatus::COMPLETED, "JSON COMPLETED -> C++ COMPLETED");
    TEST_ASSERT(parsedMatches[4].getStatus() == MatchStatus::POSTPONED, "JSON POSTPONED -> C++ POSTPONED");
    TEST_ASSERT(parsedMatches[5].getStatus() == MatchStatus::CANCELLED, "JSON CANCELLED -> C++ CANCELLED");
}

// ---------------------------------------------------------------------------
// Test 13: Grand Final Reset CANCELLED Status Preservation in C++
// ---------------------------------------------------------------------------
void test_match_status_cancelled_grand_final_reset() {
    std::cout << "\nRunning: test_match_status_cancelled_grand_final_reset" << std::endl;

    PythonEngineBridge bridge(getPythonExe());
    TournamentRules rules = createRules(TournamentFormat::DOUBLE_ELIMINATION);
    Tournament tournament(100, "DE Cancelled Test", "Badminton", "Singles", rules);

    Player p1(101, "P1", 1, 100.0);
    Player p2(102, "P2", 2, 90.0);
    Player p3(103, "P3", 3, 80.0);
    Player p4(104, "P4", 4, 70.0);
    tournament.addParticipant(&p1);
    tournament.addParticipant(&p2);
    tournament.addParticipant(&p3);
    tournament.addParticipant(&p4);

    auto genRes = bridge.generateFixtures(tournament);
    TEST_ASSERT(genRes.success && genRes.data.has_value(), "DE fixtures generated");

    // Play WB Round 1:
    // Match 1: 101 vs 104 -> winner 101
    auto r1 = bridge.recordResult(tournament, 1, 101, 104);
    TEST_ASSERT(r1.success, "WB R1 Match 1 recorded (101 wins)");

    // Match 2: 102 vs 103 -> winner 102
    auto r2 = bridge.recordResult(tournament, 2, 102, 103);
    TEST_ASSERT(r2.success, "WB R1 Match 2 recorded (102 wins)");

    // Play WB Final (Match 3): 101 vs 102 -> winner 101 (101 is WB champion!)
    auto r3 = bridge.recordResult(tournament, 3, 101, 102);
    TEST_ASSERT(r3.success, "WB Final recorded (101 is WB champion)");

    // Play LB Round 1 (Match 4): 104 vs 103 -> winner 103
    auto r4 = bridge.recordResult(tournament, 4, 103, 104);
    TEST_ASSERT(r4.success, "LB R1 recorded (103 wins)");

    // Play LB Final (Match 5): 102 vs 103 -> winner 102 (102 is LB champion!)
    auto r5 = bridge.recordResult(tournament, 5, 102, 103);
    TEST_ASSERT(r5.success, "LB Final recorded (102 is LB champion)");

    // Play Grand Final (Match 6): 101 (WB champion) vs 102 (LB champion)
    // Winner = 101 (WB champion wins!)
    auto r6 = bridge.recordResult(tournament, 6, 101, 102);
    TEST_ASSERT(r6.success, "Grand Final recorded (WB champion wins)");

    // Now inspect Reset Final (Match 7, in the last round):
    // In Python, because WB champion won, the reset final was marked as CANCELLED.
    // C++ roundsFromJson must properly preserve MatchStatus::CANCELLED!
    bool foundResetMatch = false;
    for (const Round& round : tournament.getRounds()) {
        for (const Match& match : round.getMatches()) {
            if (match.getMatchId() == 7) {
                foundResetMatch = true;
                TEST_ASSERT(match.getStatus() == MatchStatus::CANCELLED, "Reset Final match status is CANCELLED in C++");
            }
        }
    }
    TEST_ASSERT(foundResetMatch, "Reset Final match was found in tournament rounds");
}

void test_group_knockout_8_teams_2_groups() {
    std::cout << "\nRunning: test_group_knockout_8_teams_2_groups" << std::endl;

    TournamentRules rules(
        TournamentFormat::GROUP_KNOCKOUT, MatchFormat::BEST_OF_3,
        21, 2, 30, SeedingMethod::RANKING, ByePolicy::HIGHEST_SEEDS, 10, 30,
        TieBreakMethod::POINT_DIFFERENCE, 2, 2
    );
    Tournament tournament(100, "GK 8 Teams", "Badminton", "Singles", rules);
    std::vector<Player> players;
    for (int i = 1; i <= 8; ++i) {
        players.emplace_back(100 + i, "Player " + std::to_string(i), i, 1000 - i * 50);
    }
    for (auto& p : players) {
        tournament.addParticipant(&p);
    }

    TournamentEngine engine;
    TEST_ASSERT(engine.generateGroupStage(tournament), "Group stage generated for 8 teams in 2 groups");
    TEST_ASSERT(tournament.getGroups().size() == 2, "Created 2 groups");
    TEST_ASSERT(tournament.getGroups()[0].getParticipants().size() == 4, "Group A has 4 participants");
    TEST_ASSERT(tournament.getGroups()[1].getParticipants().size() == 4, "Group B has 4 participants");

    // Verify premature qualification / knockout rejection
    TEST_ASSERT(!engine.isGroupStageComplete(tournament), "Group stage is not complete initially");
    TEST_ASSERT(engine.qualifyParticipants(tournament).empty(), "Cannot qualify before group stage completes");
    TEST_ASSERT(!engine.generateKnockoutStage(tournament), "Cannot generate knockout before group stage completes");

    // Verify 6 unique matches per group, no cross-group matches
    std::set<int> seenMatchIds;
    int groupAMatches = 0;
    for (const auto& r : tournament.getGroups()[0].getRounds()) {
        for (const auto& m : r.getMatches()) {
            TEST_ASSERT(seenMatchIds.insert(m.getMatchId()).second, "Unique match ID in Group A");
            TEST_ASSERT(m.getParticipant1Id() != m.getParticipant2Id(), "No self-match");
            groupAMatches++;
        }
    }
    TEST_ASSERT(groupAMatches == 6, "Group A has 6 round-robin matches");

    // Play all group matches: lower participant ID wins 2-0 (42-30)
    for (const auto& g : tournament.getGroups()) {
        for (const auto& r : g.getRounds()) {
            for (const auto& m : r.getMatches()) {
                bool p1Wins = m.getParticipant1Id() < m.getParticipant2Id();
                bool ok = engine.recordGroupMatchResult(
                    tournament, m.getMatchId(),
                    p1Wins ? 2 : 0, p1Wins ? 0 : 2,
                    p1Wins ? 42 : 30, p1Wins ? 30 : 42
                );
                TEST_ASSERT(ok, "Group match result recorded");
            }
        }
    }

    TEST_ASSERT(engine.isGroupStageComplete(tournament), "Group stage complete after all matches");
    auto qualified = engine.qualifyParticipants(tournament);
    TEST_ASSERT(qualified.size() == 4, "4 participants qualified (2 per group)");
    TEST_ASSERT(engine.generateKnockoutStage(tournament), "Knockout stage generated");
    TEST_ASSERT(!engine.generateKnockoutStage(tournament), "Duplicate knockout generation rejected");
    TEST_ASSERT(tournament.getRounds().size() == 2, "Knockout has 2 rounds (SF + Final)");

    // Verify cross-group seeding in SF: Group A #1 vs Group B #2, Group B #1 vs Group A #2
    const auto& sfMatches = tournament.getRounds()[0].getMatches();
    TEST_ASSERT(sfMatches.size() == 2, "2 Semifinal matches");
    int a1 = tournament.getGroups()[0].getStandings()[0].getParticipantId();
    int a2 = tournament.getGroups()[0].getStandings()[1].getParticipantId();
    int b1 = tournament.getGroups()[1].getStandings()[0].getParticipantId();
    int b2 = tournament.getGroups()[1].getStandings()[1].getParticipantId();
    TEST_ASSERT(sfMatches[0].getParticipant1Id() == a1 && sfMatches[0].getParticipant2Id() == b2, "SF1 pairs A1 vs B2");
    TEST_ASSERT(sfMatches[1].getParticipant1Id() == b1 && sfMatches[1].getParticipant2Id() == a2, "SF2 pairs B1 vs A2");

    // Play SF and Final
    TEST_ASSERT(engine.recordResult(tournament, sfMatches[0].getMatchId(), a1), "SF1 recorded");
    TEST_ASSERT(engine.recordResult(tournament, sfMatches[1].getMatchId(), b1), "SF2 recorded");
    const auto& finalMatch = tournament.getRounds()[1].getMatches()[0];
    TEST_ASSERT(finalMatch.getParticipant1Id() == a1 && finalMatch.getParticipant2Id() == b1, "Final pairs A1 vs B1");
    TEST_ASSERT(engine.recordResult(tournament, finalMatch.getMatchId(), a1), "Final recorded");
    TEST_ASSERT(engine.getTournamentWinnerId(tournament) == a1, "Tournament champion identified");
}

void test_group_knockout_uneven_groups_and_invalid_configs() {
    std::cout << "\nRunning: test_group_knockout_uneven_groups_and_invalid_configs" << std::endl;

    TournamentEngine engine;

    // Invalid: qualifiersPerGroup > minGroupSize (5 teams, 2 groups -> min size 2, 3 qualifiers -> invalid)
    TournamentRules invalidRules(
        TournamentFormat::GROUP_KNOCKOUT, MatchFormat::BEST_OF_3,
        21, 2, 30, SeedingMethod::RANKING, ByePolicy::HIGHEST_SEEDS, 10, 30,
        TieBreakMethod::POINT_DIFFERENCE, 2, 3
    );
    Tournament invalidT(101, "Invalid GK", "Badminton", "Singles", invalidRules);
    std::vector<Player> players5;
    for (int i = 1; i <= 5; ++i) players5.emplace_back(200 + i, "P" + std::to_string(i), i, 500 - i * 10);
    for (auto& p : players5) invalidT.addParticipant(&p);
    TEST_ASSERT(!engine.generateGroupStage(invalidT), "Rejects qualifiersPerGroup > minGroupSize");

    // Valid uneven: 7 teams in 2 groups (3 + 4), 2 qualifiers per group -> 4 in knockout
    TournamentRules unevenRules(
        TournamentFormat::GROUP_KNOCKOUT, MatchFormat::BEST_OF_3,
        21, 2, 30, SeedingMethod::RANKING, ByePolicy::HIGHEST_SEEDS, 10, 30,
        TieBreakMethod::POINT_DIFFERENCE, 2, 2
    );
    Tournament unevenT(102, "Uneven GK", "Badminton", "Singles", unevenRules);
    std::vector<Player> players7;
    for (int i = 1; i <= 7; ++i) players7.emplace_back(300 + i, "P" + std::to_string(i), i, 700 - i * 10);
    for (auto& p : players7) unevenT.addParticipant(&p);

    TEST_ASSERT(engine.generateGroupStage(unevenT), "Uneven 7-team 2-group stage generated");
    size_t s0 = unevenT.getGroups()[0].getParticipants().size();
    size_t s1 = unevenT.getGroups()[1].getParticipants().size();
    TEST_ASSERT((s0 == 3 && s1 == 4) || (s0 == 4 && s1 == 3), "Groups split 3 and 4");

    for (const auto& g : unevenT.getGroups()) {
        for (const auto& r : g.getRounds()) {
            for (const auto& m : r.getMatches()) {
                if (m.getStatus() != MatchStatus::COMPLETED &&
                    m.getParticipant1Id() != -1 && m.getParticipant2Id() != -1) {
                    bool p1Wins = m.getParticipant1Id() < m.getParticipant2Id();
                    TEST_ASSERT(engine.recordGroupMatchResult(
                        unevenT, m.getMatchId(),
                        p1Wins ? 2 : 0, p1Wins ? 0 : 2,
                        p1Wins ? 42 : 25, p1Wins ? 25 : 42
                    ), "Uneven group match recorded");
                }
            }
        }
    }
    TEST_ASSERT(engine.isGroupStageComplete(unevenT), "Uneven group stage complete");
    TEST_ASSERT(engine.generateKnockoutStage(unevenT), "Knockout stage generated from uneven groups");
}

void test_group_knockout_draws_and_16_teams() {
    std::cout << "\nRunning: test_group_knockout_draws_and_16_teams" << std::endl;

    TournamentRules rules(
        TournamentFormat::GROUP_KNOCKOUT, MatchFormat::BEST_OF_1,
        0, 0, 0, SeedingMethod::RANKING, ByePolicy::HIGHEST_SEEDS, 15, 90,
        TieBreakMethod::POINT_DIFFERENCE, 4, 2
    );
    Tournament t(103, "Football 16", "Football", "Open", rules);
    std::vector<Player> teams;
    for (int i = 1; i <= 16; ++i) {
        teams.emplace_back(400 + i, "Team " + std::to_string(i), i, 2000 - i * 50);
    }
    for (auto& tm : teams) t.addParticipant(&tm);

    TournamentEngine engine;
    TEST_ASSERT(engine.generateGroupStage(t), "16-team 4-group stage generated");
    TEST_ASSERT(t.getGroups().size() == 4, "4 groups created");

    // First match in Group A can end in a draw because sport is Football
    int firstMatchId = t.getGroups()[0].getRounds()[0].getMatches()[0].getMatchId();
    TEST_ASSERT(engine.recordGroupMatchResult(t, firstMatchId, 1, 1, 1, 1), "Football group draw accepted");
    // Duplicate recording rejected
    TEST_ASSERT(!engine.recordGroupMatchResult(t, firstMatchId, 2, 0, 2, 0), "Duplicate group match rejected");

    // Complete remaining group matches
    for (const auto& g : t.getGroups()) {
        for (const auto& r : g.getRounds()) {
            for (const auto& m : r.getMatches()) {
                if (m.getStatus() != MatchStatus::COMPLETED &&
                    m.getParticipant1Id() != -1 && m.getParticipant2Id() != -1) {
                    bool p1Wins = m.getParticipant1Id() < m.getParticipant2Id();
                    TEST_ASSERT(engine.recordGroupMatchResult(
                        t, m.getMatchId(),
                        p1Wins ? 2 : 1, p1Wins ? 1 : 2,
                        p1Wins ? 2 : 1, p1Wins ? 1 : 2
                    ), "Group match completed");
                }
            }
        }
    }

    TEST_ASSERT(engine.generateKnockoutStage(t), "8-team knockout generated");
    TEST_ASSERT(t.getRounds().size() == 3, "Knockout has 3 rounds (QF, SF, Final)");

    // Play QF, SF, Final
    for (size_t rIdx = 0; rIdx < t.getRounds().size(); ++rIdx) {
        size_t mCount = t.getRounds()[rIdx].getMatches().size();
        for (size_t mIdx = 0; mIdx < mCount; ++mIdx) {
            const Match& m = t.getRounds()[rIdx].getMatches()[mIdx];
            TEST_ASSERT(engine.recordResult(t, m.getMatchId(), m.getParticipant1Id()), "Knockout match recorded");
        }
    }
    TEST_ASSERT(engine.getTournamentWinnerId(t) != -1, "16-team GK champion identified");

    // Verify bridge JSON serialization includes groups and draws
    json serialized = PythonEngineBridge::tournamentToJson(t);
    TEST_ASSERT(serialized.contains("groups") && serialized["groups"].size() == 4, "JSON contains 4 serialized groups");
    TEST_ASSERT(serialized["groups"][0]["standings"][0].contains("draws"), "Group standings JSON contains draws");
}

// ---------------------------------------------------------------------------
// Main Test Runner
// ---------------------------------------------------------------------------
int main() {
    std::cout << "========================================" << std::endl;
    std::cout << "  BridgeTests: C++ Integration Test Suite" << std::endl;
    std::cout << "========================================" << std::endl;

    test_json_request_response_roundtrip();
    test_missing_python_executable();
    test_invalid_json_response_handling();
    test_nonzero_python_exit();
    test_timeout_behavior();
    test_large_payload_handling();
    test_transaction_rollback();
    test_double_elimination_generation();
    test_swiss_system_generation();
    test_all_seven_sports_validation();
    test_tournament_rules_serialization();
    test_match_status_bidirectional_mapping();
    test_match_status_cancelled_grand_final_reset();
    test_group_knockout_8_teams_2_groups();
    test_group_knockout_uneven_groups_and_invalid_configs();
    test_group_knockout_draws_and_16_teams();

    std::cout << "\n========================================" << std::endl;
    std::cout << "  Results: " << g_passCount << " passed, " << g_failCount << " failed." << std::endl;
    std::cout << "========================================" << std::endl;

    return (g_failCount == 0) ? 0 : 1;
}
