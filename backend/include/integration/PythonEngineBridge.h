#ifndef PYTHON_ENGINE_BRIDGE_H
#define PYTHON_ENGINE_BRIDGE_H

#include <string>
#include <vector>
#include <optional>
#include <nlohmann/json.hpp>

#include "../models/Tournament.h"
#include "../models/Round.h"
#include "../models/Match.h"
#include "../models/Standing.h"

using json = nlohmann::json;

// Structured outcome wrapper for bridge calls
template <typename T>
struct BridgeResult {
    bool success;
    std::string errorMessage;
    std::optional<T> data;
    int exitCode;
    std::string diagnosticLog;

    static BridgeResult<T> ok(T value, const std::string& log = "") {
        return {true, "", std::make_optional(std::move(value)), 0, log};
    }

    static BridgeResult<T> fail(const std::string& err, int code = -1, const std::string& log = "") {
        return {false, err, std::nullopt, code, log};
    }
};

// Generic sport score validation result
struct ScoreValidationResult {
    bool isValid = false;
    int winnerId = -1;
    int loserId = -1;
    bool isDraw = false;
    int p1Score = 0;
    int p2Score = 0;
    std::string summary;
    std::string errorMessage;
    json details;
};

class PythonEngineBridge {
public:
    PythonEngineBridge(
        const std::string& pythonExecutable = "python",
        const std::string& scriptPath = "python_engine/cli.py",
        int timeoutMs = 15000
    );

    // Configuration
    void setPythonExecutable(const std::string& executable);
    std::string getPythonExecutable() const;

    void setScriptPath(const std::string& path);
    std::string getScriptPath() const;

    void setTimeoutMs(int timeoutMs);
    int getTimeoutMs() const;

    // Format Generation
    BridgeResult<std::vector<Round>> generateFixtures(Tournament& tournament);
    BridgeResult<Round> generateNextRound(Tournament& tournament);

    // Score Validation
    BridgeResult<ScoreValidationResult> validateScore(
        const std::string& sportName,
        int participant1Id,
        int participant2Id,
        const json& scoreData,
        bool allowDraws = false
    );

    // Result Recording (Transactional: updates tournament only upon verified success and consistency)
    BridgeResult<bool> recordResult(
        Tournament& tournament,
        int matchId,
        int winnerId,
        int loserId = -1,
        bool isDraw = false,
        const json& scoreData = json::object()
    );

    // Standings Retrieval
    BridgeResult<std::vector<Standing>> getStandings(const Tournament& tournament);

    // Match Scheduling
    BridgeResult<json> scheduleMatches(
        const Tournament& tournament,
        const json& venuesJson,
        const json& rulesJson
    );

    // Serialization utilities
    static json tournamentToJson(const Tournament& tournament);
    static std::vector<Round> roundsFromJson(const json& roundsJson);
    static std::vector<Standing> standingsFromJson(const json& standingsJson);

    // Low-level Windows CreateProcessW pipe execution with explicit handle list inheritance
    BridgeResult<std::string> executeCommand(
        const std::string& commandName,
        const json& requestPayload
    );

private:
    std::string pythonExecutable_;
    std::string scriptPath_;
    int timeoutMs_;

    // Consistency verification helper
    static bool verifyTournamentConsistency(const Tournament& original, const json& updatedJson);
};

#endif // PYTHON_ENGINE_BRIDGE_H
