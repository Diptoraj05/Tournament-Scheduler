#include "../../include/integration/PythonEngineBridge.h"
#include <iostream>
#include <sstream>
#include <vector>
#include <thread>
#include <future>
#include <cstring>
#include <unordered_set>

#ifdef _WIN32
#include <windows.h>
#endif

// RAII Handle wrapper for Windows HANDLE management
#ifdef _WIN32
struct AutoHandle {
    HANDLE handle = INVALID_HANDLE_VALUE;
    AutoHandle() = default;
    explicit AutoHandle(HANDLE h) : handle(h) {}
    ~AutoHandle() { reset(); }

    void reset(HANDLE h = INVALID_HANDLE_VALUE) {
        if (handle != INVALID_HANDLE_VALUE && handle != NULL) {
            CloseHandle(handle);
            handle = INVALID_HANDLE_VALUE;
        }
        handle = h;
    }

    HANDLE get() const { return handle; }
    HANDLE* put() { reset(); return &handle; }
    bool isValid() const { return handle != INVALID_HANDLE_VALUE && handle != NULL; }

    AutoHandle(const AutoHandle&) = delete;
    AutoHandle& operator=(const AutoHandle&) = delete;

    AutoHandle(AutoHandle&& other) noexcept : handle(other.handle) {
        other.handle = INVALID_HANDLE_VALUE;
    }
    AutoHandle& operator=(AutoHandle&& other) noexcept {
        if (this != &other) {
            reset(other.handle);
            other.handle = INVALID_HANDLE_VALUE;
        }
        return *this;
    }
};

// RAII wrapper for PROC_THREAD_ATTRIBUTE_LIST
struct AutoProcThreadAttributeList {
    LPPROC_THREAD_ATTRIBUTE_LIST pList = nullptr;
    std::vector<BYTE> buffer;

    AutoProcThreadAttributeList() = default;
    ~AutoProcThreadAttributeList() {
        if (pList) {
            DeleteProcThreadAttributeList(pList);
            pList = nullptr;
        }
    }

    bool initialize(DWORD attributeCount) {
        SIZE_T size = 0;
        InitializeProcThreadAttributeList(NULL, attributeCount, 0, &size);
        if (size == 0) return false;
        buffer.resize(size);
        pList = reinterpret_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(buffer.data());
        return InitializeProcThreadAttributeList(pList, attributeCount, 0, &size) != FALSE;
    }

    LPPROC_THREAD_ATTRIBUTE_LIST get() const { return pList; }

    AutoProcThreadAttributeList(const AutoProcThreadAttributeList&) = delete;
    AutoProcThreadAttributeList& operator=(const AutoProcThreadAttributeList&) = delete;
};
#endif

PythonEngineBridge::PythonEngineBridge(
    const std::string& pythonExecutable,
    const std::string& scriptPath,
    int timeoutMs
)
    : pythonExecutable_(pythonExecutable),
      scriptPath_(scriptPath),
      timeoutMs_(timeoutMs) {}

void PythonEngineBridge::setPythonExecutable(const std::string& executable) {
    pythonExecutable_ = executable;
}

std::string PythonEngineBridge::getPythonExecutable() const {
    return pythonExecutable_;
}

void PythonEngineBridge::setScriptPath(const std::string& path) {
    scriptPath_ = path;
}

std::string PythonEngineBridge::getScriptPath() const {
    return scriptPath_;
}

void PythonEngineBridge::setTimeoutMs(int timeoutMs) {
    timeoutMs_ = timeoutMs;
}

int PythonEngineBridge::getTimeoutMs() const {
    return timeoutMs_;
}

// ---------------------------------------------------------------------------
// Subprocess Execution with Pipe Concurrency and Explicit Handle Whitelist
// ---------------------------------------------------------------------------

BridgeResult<std::string> PythonEngineBridge::executeCommand(
    const std::string& commandName,
    const json& requestPayload
) {
#ifdef _WIN32
    SECURITY_ATTRIBUTES sa;
    sa.nLength = sizeof(SECURITY_ATTRIBUTES);
    sa.bInheritHandle = TRUE;
    sa.lpSecurityDescriptor = NULL;

    // 1. Create pipes for STDIN, STDOUT, and STDERR
    AutoHandle hStdinRead, hStdinWrite;
    AutoHandle hStdoutRead, hStdoutWrite;
    AutoHandle hStderrRead, hStderrWrite;

    if (!CreatePipe(hStdinRead.put(), hStdinWrite.put(), &sa, 0)) {
        return BridgeResult<std::string>::fail("Failed to create STDIN pipe.");
    }
    if (!CreatePipe(hStdoutRead.put(), hStdoutWrite.put(), &sa, 0)) {
        return BridgeResult<std::string>::fail("Failed to create STDOUT pipe.");
    }
    if (!CreatePipe(hStderrRead.put(), hStderrWrite.put(), &sa, 0)) {
        return BridgeResult<std::string>::fail("Failed to create STDERR pipe.");
    }

    // Ensure parent-side pipe handles are strictly NON-INHERITABLE
    SetHandleInformation(hStdinWrite.get(), HANDLE_FLAG_INHERIT, 0);
    SetHandleInformation(hStdoutRead.get(), HANDLE_FLAG_INHERIT, 0);
    SetHandleInformation(hStderrRead.get(), HANDLE_FLAG_INHERIT, 0);

    // 2. Build quoted command line: "python.exe" "scriptPath" "commandName"
    std::wstring wCmdLine;
    auto toWString = [](const std::string& s) {
        return std::wstring(s.begin(), s.end());
    };

    wCmdLine = L"\"" + toWString(pythonExecutable_) + L"\" \"" +
               toWString(scriptPath_) + L"\" \"" +
               toWString(commandName) + L"\"";

    // 3. Configure STARTUPINFOEXW and PROC_THREAD_ATTRIBUTE_HANDLE_LIST
    STARTUPINFOEXW siEx;
    ZeroMemory(&siEx, sizeof(STARTUPINFOEXW));
    siEx.StartupInfo.cb = sizeof(STARTUPINFOEXW);
    siEx.StartupInfo.hStdInput = hStdinRead.get();
    siEx.StartupInfo.hStdOutput = hStdoutWrite.get();
    siEx.StartupInfo.hStdError = hStderrWrite.get();
    siEx.StartupInfo.dwFlags |= STARTF_USESTDHANDLES;

    AutoProcThreadAttributeList attrList;
    HANDLE inheritHandles[3] = { hStdinRead.get(), hStdoutWrite.get(), hStderrWrite.get() };

    DWORD creationFlags = CREATE_NO_WINDOW;

    if (attrList.initialize(1)) {
        if (UpdateProcThreadAttribute(
                attrList.get(),
                0,
                PROC_THREAD_ATTRIBUTE_HANDLE_LIST,
                inheritHandles,
                sizeof(inheritHandles),
                NULL,
                NULL)) {
            siEx.lpAttributeList = attrList.get();
            creationFlags |= EXTENDED_STARTUPINFO_PRESENT;
        }
    }

    PROCESS_INFORMATION pi;
    ZeroMemory(&pi, sizeof(PROCESS_INFORMATION));

    std::vector<wchar_t> cmdBuf(wCmdLine.begin(), wCmdLine.end());
    cmdBuf.push_back(L'\0');

    BOOL created = CreateProcessW(
        NULL,
        cmdBuf.data(),
        NULL,
        NULL,
        TRUE, // inherit explicitly whitelisted handles
        creationFlags,
        NULL,
        NULL,
        &siEx.StartupInfo,
        &pi
    );

    if (!created) {
        DWORD err = GetLastError();
        return BridgeResult<std::string>::fail(
            "Failed to launch Python process (Error " + std::to_string(err) +
            "). Executable: '" + pythonExecutable_ + "'",
            static_cast<int>(err)
        );
    }

    AutoHandle hProcess(pi.hProcess);
    AutoHandle hThread(pi.hThread);

    // 4. Close child pipe handles in parent immediately so child holds the only copies
    hStdinRead.reset();
    hStdoutWrite.reset();
    hStderrWrite.reset();

    // 5. Immediately start concurrent reader threads for STDOUT and STDERR
    std::string stdoutContent;
    std::string stderrContent;

    auto readPipeToString = [](HANDLE hPipe, std::string* outStr) {
        std::vector<char> buffer(8192);
        DWORD bytesRead = 0;
        while (ReadFile(hPipe, buffer.data(), static_cast<DWORD>(buffer.size()), &bytesRead, NULL) && bytesRead > 0) {
            outStr->append(buffer.data(), bytesRead);
        }
    };

    HANDLE rawStdout = hStdoutRead.get();
    HANDLE rawStderr = hStderrRead.get();

    std::thread stdoutThread(readPipeToString, rawStdout, &stdoutContent);
    std::thread stderrThread(readPipeToString, rawStderr, &stderrContent);

    // 6. Write JSON request to STDIN pipe concurrently to prevent deadlock on large inputs
    std::string requestStr = requestPayload.dump();
    HANDLE rawStdinWrite = hStdinWrite.get();

    std::thread stdinThread([rawStdinWrite, &requestStr, &hStdinWrite]() {
        DWORD totalBytes = static_cast<DWORD>(requestStr.size());
        const char* ptr = requestStr.data();
        while (totalBytes > 0) {
            DWORD chunk = 0;
            if (!WriteFile(rawStdinWrite, ptr, totalBytes, &chunk, NULL) || chunk == 0) {
                break;
            }
            totalBytes -= chunk;
            ptr += chunk;
        }
        hStdinWrite.reset(); // Signal EOF to child
    });

    // 7. Wait for process completion with configured timeout
    DWORD waitRes = WaitForSingleObject(hProcess.get(), static_cast<DWORD>(timeoutMs_));
    bool timedOut = false;

    if (waitRes == WAIT_TIMEOUT) {
        timedOut = true;
        TerminateProcess(hProcess.get(), 1);
        hStdinWrite.reset(); // Cancel any pending/blocked stdin write
    }

    // Join stdin, stdout, and stderr threads
    if (stdinThread.joinable()) stdinThread.join();
    if (stdoutThread.joinable()) stdoutThread.join();
    if (stderrThread.joinable()) stderrThread.join();

    if (timedOut) {
        return BridgeResult<std::string>::fail(
            "Python process timed out after " + std::to_string(timeoutMs_) + " ms.",
            -1,
            stderrContent
        );
    }

    DWORD exitCode = 0;
    GetExitCodeProcess(hProcess.get(), &exitCode);

    if (exitCode != 0) {
        try {
            json errJson = json::parse(stdoutContent);
            if (errJson.contains("error")) {
                return BridgeResult<std::string>::fail(
                    errJson["error"].get<std::string>(),
                    static_cast<int>(exitCode),
                    stderrContent
                );
            }
        } catch (...) {}

        return BridgeResult<std::string>::fail(
            "Python process exited with non-zero exit code: " + std::to_string(exitCode) +
            (!stderrContent.empty() ? "\nSTDERR:\n" + stderrContent : ""),
            static_cast<int>(exitCode),
            stderrContent
        );
    }

    return BridgeResult<std::string>::ok(stdoutContent, stderrContent);
#else
    return BridgeResult<std::string>::fail("PythonEngineBridge is only supported on Windows.");
#endif
}

// ---------------------------------------------------------------------------
// Consistency Verification Helper
// ---------------------------------------------------------------------------

bool PythonEngineBridge::verifyTournamentConsistency(
    const Tournament& original,
    const json& updatedJson
) {
    if (!updatedJson.is_object()) return false;

    // Check tournament ID
    if (!updatedJson.contains("tournamentId") ||
        updatedJson["tournamentId"].get<int>() != original.getTournamentId()) {
        return false;
    }

    // Check participants integrity
    if (updatedJson.contains("participants") && updatedJson["participants"].is_array()) {
        const auto& participantsJson = updatedJson["participants"];
        const auto& originalParticipants = original.getParticipants();
        if (participantsJson.size() != originalParticipants.size()) {
            return false;
        }

        std::unordered_set<int> origIds;
        for (const auto* p : originalParticipants) {
            if (p) origIds.insert(p->getId());
        }

        for (const auto& pj : participantsJson) {
            if (!pj.contains("id") || origIds.find(pj["id"].get<int>()) == origIds.end()) {
                return false;
            }
        }
    }

    // Verify completed matches are not corrupted
    if (updatedJson.contains("rounds") && updatedJson["rounds"].is_array()) {
        for (const auto& rj : updatedJson["rounds"]) {
            if (!rj.contains("matches") || !rj["matches"].is_array()) continue;
            for (const auto& mj : rj["matches"]) {
                if (!mj.contains("matchId")) return false;
                std::string st = mj.contains("status") ? mj["status"].get<std::string>() : "PENDING";
                if (st == "COMPLETED") {
                    int winnerId = mj.contains("winnerId") ? mj["winnerId"].get<int>() : -1;
                    int p1 = mj.contains("participant1Id") ? mj["participant1Id"].get<int>() : -1;
                    int p2 = mj.contains("participant2Id") ? mj["participant2Id"].get<int>() : -1;
                    // In a completed match without draw, winner must be one of the participants
                    if (winnerId != -1 && winnerId != p1 && winnerId != p2) {
                        return false;
                    }
                }
            }
        }
    }

    return true;
}

// ---------------------------------------------------------------------------
// Serialization Utilities
// ---------------------------------------------------------------------------

json PythonEngineBridge::tournamentToJson(const Tournament& tournament) {
    json j = json::object();
    j["tournamentId"] = tournament.getTournamentId();
    j["name"] = tournament.getName();
    j["sport"] = tournament.getSport();
    j["category"] = tournament.getCategory();

    // Rules
    const TournamentRules& tr = tournament.getRules();
    json rules = json::object();
    switch (tr.getFormat()) {
        case TournamentFormat::SINGLE_ELIMINATION: rules["format"] = "SINGLE_ELIMINATION"; break;
        case TournamentFormat::ROUND_ROBIN: rules["format"] = "ROUND_ROBIN"; break;
        case TournamentFormat::GROUP_KNOCKOUT: rules["format"] = "GROUP_KNOCKOUT"; break;
        case TournamentFormat::DOUBLE_ELIMINATION: rules["format"] = "DOUBLE_ELIMINATION"; break;
        case TournamentFormat::SWISS: rules["format"] = "SWISS"; break;
    }

    switch (tr.getMatchFormat()) {
        case MatchFormat::BEST_OF_1: rules["matchFormat"] = "BEST_OF_1"; break;
        case MatchFormat::BEST_OF_3: rules["matchFormat"] = "BEST_OF_3"; break;
        case MatchFormat::BEST_OF_5: rules["matchFormat"] = "BEST_OF_5"; break;
    }

    rules["pointsPerGame"] = tr.getPointsPerGame();
    rules["winBy"] = tr.getWinBy();
    rules["maximumPoints"] = tr.getMaximumPoints();

    switch (tr.getSeedingMethod()) {
        case SeedingMethod::RANKING: rules["seedingMethod"] = "RANKING"; break;
        case SeedingMethod::MANUAL: rules["seedingMethod"] = "MANUAL"; break;
        case SeedingMethod::RANDOM: rules["seedingMethod"] = "RANDOM"; break;
        case SeedingMethod::HYBRID: rules["seedingMethod"] = "HYBRID"; break;
    }

    switch (tr.getByePolicy()) {
        case ByePolicy::HIGHEST_SEEDS: rules["byePolicy"] = "HIGHEST_SEEDS"; break;
        case ByePolicy::RANDOM: rules["byePolicy"] = "RANDOM"; break;
        case ByePolicy::BALANCED: rules["byePolicy"] = "BALANCED"; break;
    }

    rules["restMinutes"] = tr.getRestMinutes();
    rules["matchDurationMinutes"] = tr.getMatchDurationMinutes();

    switch (tr.getTieBreakMethod()) {
        case TieBreakMethod::HEAD_TO_HEAD: rules["tieBreakMethod"] = "HEAD_TO_HEAD"; break;
        case TieBreakMethod::GAME_DIFFERENCE: rules["tieBreakMethod"] = "GAME_DIFFERENCE"; break;
        case TieBreakMethod::POINT_DIFFERENCE: rules["tieBreakMethod"] = "POINT_DIFFERENCE"; break;
        case TieBreakMethod::TOTAL_POINTS: rules["tieBreakMethod"] = "TOTAL_POINTS"; break;
    }

    rules["numberOfGroups"] = tr.getNumberOfGroups();
    rules["qualifiersPerGroup"] = tr.getQualifiersPerGroup();

    rules["pointsForWin"] = 1.0;
    rules["pointsForDraw"] = 0.5;
    rules["allowGrandFinalReset"] = true;
    j["rules"] = rules;

    // Participants
    json participants = json::array();
    for (const Participant* p : tournament.getParticipants()) {
        if (!p) continue;
        json pj = json::object();
        pj["id"] = p->getId();
        pj["name"] = p->getName();
        pj["rankingValue"] = p->getRankingValue();
        pj["type"] = (p->getType() == ParticipantType::PLAYER) ? "PLAYER" : "TEAM";
        participants.push_back(pj);
    }
    j["participants"] = participants;

    // Rounds
    json rounds = json::array();
    for (const Round& r : tournament.getRounds()) {
        json rj = json::object();
        rj["roundId"] = r.getRoundId();
        rj["tournamentId"] = r.getTournamentId();
        rj["roundNumber"] = r.getRoundNumber();
        rj["roundName"] = r.getRoundName();

        json matches = json::array();
        for (const Match& m : r.getMatches()) {
            json mj = json::object();
            mj["matchId"] = m.getMatchId();
            mj["roundId"] = m.getRoundId();
            mj["matchNumber"] = m.getMatchNumber();
            mj["participant1Id"] = m.getParticipant1Id();
            mj["participant2Id"] = m.getParticipant2Id();
            mj["sourceMatch1Id"] = m.getSourceMatch1Id();
            mj["sourceMatch2Id"] = m.getSourceMatch2Id();
            mj["winnerId"] = m.getWinnerId();
            switch (m.getStatus()) {
                case MatchStatus::PENDING: mj["status"] = "PENDING"; break;
                case MatchStatus::SCHEDULED: mj["status"] = "SCHEDULED"; break;
                case MatchStatus::LIVE: mj["status"] = "LIVE"; break;
                case MatchStatus::COMPLETED: mj["status"] = "COMPLETED"; break;
                case MatchStatus::POSTPONED: mj["status"] = "POSTPONED"; break;
                case MatchStatus::CANCELLED: mj["status"] = "CANCELLED"; break;
            }
            matches.push_back(mj);
        }
        rj["matches"] = matches;
        rounds.push_back(rj);
    }
    j["rounds"] = rounds;

    // Standings
    json standings = json::array();
    for (const Standing& s : tournament.getStandings()) {
        json sj = json::object();
        sj["participantId"] = s.getParticipantId();
        sj["matchesPlayed"] = s.getMatchesPlayed();
        sj["wins"] = s.getWins();
        sj["losses"] = s.getLosses();
        sj["draws"] = s.getDraws();
        sj["points"] = s.getPoints();
        sj["gamesWon"] = s.getGamesWon();
        sj["gamesLost"] = s.getGamesLost();
        sj["pointsScored"] = s.getPointsScored();
        sj["pointsConceded"] = s.getPointsConceded();
        standings.push_back(sj);
    }
    j["standings"] = standings;

    // Groups
    json groups = json::array();
    for (const Group& g : tournament.getGroups()) {
        json gj = json::object();
        gj["groupId"] = g.getGroupId();
        gj["groupName"] = g.getGroupName();

        json gParticipants = json::array();
        for (const Participant* p : g.getParticipants()) {
            if (!p) continue;
            json pj = json::object();
            pj["id"] = p->getId();
            pj["name"] = p->getName();
            pj["rankingValue"] = p->getRankingValue();
            pj["type"] = (p->getType() == ParticipantType::PLAYER) ? "PLAYER" : "TEAM";
            gParticipants.push_back(pj);
        }
        gj["participants"] = gParticipants;

        json gRounds = json::array();
        for (const Round& r : g.getRounds()) {
            json rj = json::object();
            rj["roundId"] = r.getRoundId();
            rj["tournamentId"] = r.getTournamentId();
            rj["roundNumber"] = r.getRoundNumber();
            rj["roundName"] = r.getRoundName();
            json matches = json::array();
            for (const Match& m : r.getMatches()) {
                json mj = json::object();
                mj["matchId"] = m.getMatchId();
                mj["roundId"] = m.getRoundId();
                mj["matchNumber"] = m.getMatchNumber();
                mj["participant1Id"] = m.getParticipant1Id();
                mj["participant2Id"] = m.getParticipant2Id();
                mj["sourceMatch1Id"] = m.getSourceMatch1Id();
                mj["sourceMatch2Id"] = m.getSourceMatch2Id();
                mj["winnerId"] = m.getWinnerId();
                switch (m.getStatus()) {
                    case MatchStatus::PENDING: mj["status"] = "PENDING"; break;
                    case MatchStatus::SCHEDULED: mj["status"] = "SCHEDULED"; break;
                    case MatchStatus::LIVE: mj["status"] = "LIVE"; break;
                    case MatchStatus::COMPLETED: mj["status"] = "COMPLETED"; break;
                    case MatchStatus::POSTPONED: mj["status"] = "POSTPONED"; break;
                    case MatchStatus::CANCELLED: mj["status"] = "CANCELLED"; break;
                }
                matches.push_back(mj);
            }
            rj["matches"] = matches;
            gRounds.push_back(rj);
        }
        gj["rounds"] = gRounds;

        json gStandings = json::array();
        for (const Standing& s : g.getStandings()) {
            json sj = json::object();
            sj["participantId"] = s.getParticipantId();
            sj["matchesPlayed"] = s.getMatchesPlayed();
            sj["wins"] = s.getWins();
            sj["losses"] = s.getLosses();
            sj["draws"] = s.getDraws();
            sj["points"] = s.getPoints();
            sj["gamesWon"] = s.getGamesWon();
            sj["gamesLost"] = s.getGamesLost();
            sj["pointsScored"] = s.getPointsScored();
            sj["pointsConceded"] = s.getPointsConceded();
            gStandings.push_back(sj);
        }
        gj["standings"] = gStandings;
        groups.push_back(gj);
    }
    j["groups"] = groups;

    return j;
}

std::vector<Round> PythonEngineBridge::roundsFromJson(const json& roundsJson) {
    std::vector<Round> rounds;
    if (!roundsJson.is_array()) return rounds;

    for (size_t i = 0; i < roundsJson.size(); ++i) {
        const json& rj = roundsJson[i];
        int roundId = rj.contains("roundId") ? rj["roundId"].get<int>() : static_cast<int>(i + 1);
        int tournamentId = rj.contains("tournamentId") ? rj["tournamentId"].get<int>() : 1;
        int roundNum = rj.contains("roundNumber") ? rj["roundNumber"].get<int>() : static_cast<int>(i + 1);
        std::string roundName = rj.contains("roundName") ? rj["roundName"].get<std::string>() : ("Round " + std::to_string(roundNum));

        Round round(roundId, tournamentId, roundNum, roundName);

        if (rj.contains("matches") && rj["matches"].is_array()) {
            const json& mj = rj["matches"];
            for (size_t j = 0; j < mj.size(); ++j) {
                const json& m = mj[j];
                int mId = m.contains("matchId") ? m["matchId"].get<int>() : static_cast<int>(j + 1);
                int rId = m.contains("roundId") ? m["roundId"].get<int>() : roundId;
                int mNum = m.contains("matchNumber") ? m["matchNumber"].get<int>() : static_cast<int>(j + 1);

                Match match(mId, rId, mNum);
                match.setParticipant1Id(m.contains("participant1Id") ? m["participant1Id"].get<int>() : -1);
                match.setParticipant2Id(m.contains("participant2Id") ? m["participant2Id"].get<int>() : -1);
                match.setSourceMatch1Id(m.contains("sourceMatch1Id") ? m["sourceMatch1Id"].get<int>() : -1);
                match.setSourceMatch2Id(m.contains("sourceMatch2Id") ? m["sourceMatch2Id"].get<int>() : -1);
                match.setWinnerId(m.contains("winnerId") ? m["winnerId"].get<int>() : -1);

                std::string st = m.contains("status") ? m["status"].get<std::string>() : "PENDING";
                if (st == "COMPLETED") match.setStatus(MatchStatus::COMPLETED);
                else if (st == "SCHEDULED") match.setStatus(MatchStatus::SCHEDULED);
                else if (st == "LIVE") match.setStatus(MatchStatus::LIVE);
                else if (st == "POSTPONED") match.setStatus(MatchStatus::POSTPONED);
                else if (st == "CANCELLED") match.setStatus(MatchStatus::CANCELLED);
                else match.setStatus(MatchStatus::PENDING);

                round.addMatch(match);
            }
        }
        rounds.push_back(round);
    }
    return rounds;
}

std::vector<Standing> PythonEngineBridge::standingsFromJson(const json& standingsJson) {
    std::vector<Standing> standings;
    if (!standingsJson.is_array()) return standings;

    for (size_t i = 0; i < standingsJson.size(); ++i) {
        const json& sj = standingsJson[i];
        int pId = sj["participantId"].get<int>();
        Standing s(pId);
        int played = sj.contains("matchesPlayed") ? sj["matchesPlayed"].get<int>() : 0;
        int wins = sj.contains("wins") ? sj["wins"].get<int>() : 0;
        int losses = sj.contains("losses") ? sj["losses"].get<int>() : 0;
        int draws = sj.contains("draws") ? sj["draws"].get<int>() : 0;
        for (int w = 0; w < wins; ++w) s.recordWin();
        for (int l = 0; l < losses; ++l) s.recordLoss();
        for (int d = 0; d < draws; ++d) s.recordDraw();
        s.addGames(
            sj.contains("gamesWon") ? sj["gamesWon"].get<int>() : 0,
            sj.contains("gamesLost") ? sj["gamesLost"].get<int>() : 0
        );
        s.addPoints(
            sj.contains("pointsScored") ? sj["pointsScored"].get<int>() : 0,
            sj.contains("pointsConceded") ? sj["pointsConceded"].get<int>() : 0
        );
        standings.push_back(s);
    }
    return standings;
}

// ---------------------------------------------------------------------------
// High-Level Bridge API Implementations
// ---------------------------------------------------------------------------

BridgeResult<std::vector<Round>> PythonEngineBridge::generateFixtures(Tournament& tournament) {
    json payload = json::object();
    payload["tournament"] = tournamentToJson(tournament);

    auto execRes = executeCommand("generate", payload);
    if (!execRes.success) {
        return BridgeResult<std::vector<Round>>::fail(execRes.errorMessage, execRes.exitCode, execRes.diagnosticLog);
    }

    try {
        json resp = json::parse(execRes.data.value());
        if (!resp["success"].get<bool>()) {
            return BridgeResult<std::vector<Round>>::fail(
                resp.contains("error") ? resp["error"].get<std::string>() : "Unknown fixture generation failure."
            );
        }

        const json& data = resp["data"];
        if (data.contains("tournament") && !verifyTournamentConsistency(tournament, data["tournament"])) {
            return BridgeResult<std::vector<Round>>::fail("Consistency check failed on generated fixtures; original state preserved.");
        }

        std::vector<Round> generatedRounds = roundsFromJson(data["rounds"]);

        // Transactional update: apply only upon verified consistency
        tournament.getRounds() = generatedRounds;
        if (data.contains("tournament") && data["tournament"].contains("standings")) {
            tournament.getStandings() = standingsFromJson(data["tournament"]["standings"]);
        }

        return BridgeResult<std::vector<Round>>::ok(generatedRounds, execRes.diagnosticLog);
    } catch (const std::exception& e) {
        return BridgeResult<std::vector<Round>>::fail("Failed to parse fixture response: " + std::string(e.what()));
    }
}

BridgeResult<Round> PythonEngineBridge::generateNextRound(Tournament& tournament) {
    json payload = json::object();
    payload["tournament"] = tournamentToJson(tournament);

    auto execRes = executeCommand("generate-next-round", payload);
    if (!execRes.success) {
        return BridgeResult<Round>::fail(execRes.errorMessage, execRes.exitCode, execRes.diagnosticLog);
    }

    try {
        json resp = json::parse(execRes.data.value());
        if (!resp["success"].get<bool>()) {
            return BridgeResult<Round>::fail(resp["error"].get<std::string>());
        }

        const json& data = resp["data"];
        if (data["round"].is_null()) {
            return BridgeResult<Round>::fail("Tournament already finished or no next round available.");
        }

        json roundArray = json::array();
        roundArray.push_back(data["round"]);
        auto parsedRounds = roundsFromJson(roundArray);
        if (parsedRounds.empty()) {
            return BridgeResult<Round>::fail("Failed to parse next round object.");
        }

        // Transactional update: append new round to tournament
        tournament.getRounds().push_back(parsedRounds[0]);

        return BridgeResult<Round>::ok(parsedRounds[0], execRes.diagnosticLog);
    } catch (const std::exception& e) {
        return BridgeResult<Round>::fail("Failed to parse next round response: " + std::string(e.what()));
    }
}

BridgeResult<ScoreValidationResult> PythonEngineBridge::validateScore(
    const std::string& sportName,
    int participant1Id,
    int participant2Id,
    const json& scoreData,
    bool allowDraws
) {
    json payload = json::object();
    payload["sportName"] = sportName;
    payload["participant1Id"] = participant1Id;
    payload["participant2Id"] = participant2Id;
    payload["scoreData"] = scoreData;
    payload["allowDraws"] = allowDraws;

    auto execRes = executeCommand("validate-score", payload);
    if (!execRes.success) {
        return BridgeResult<ScoreValidationResult>::fail(execRes.errorMessage, execRes.exitCode, execRes.diagnosticLog);
    }

    try {
        json resp = json::parse(execRes.data.value());
        if (!resp["success"].get<bool>()) {
            ScoreValidationResult failure;
            failure.isValid = false;
            failure.errorMessage = resp.contains("error") ? resp["error"].get<std::string>() : "Validation rejected.";
            return BridgeResult<ScoreValidationResult>::ok(failure, execRes.diagnosticLog);
        }

        const json& d = resp["data"];
        ScoreValidationResult res;
        res.isValid = d["isValid"].get<bool>();
        res.winnerId = d["winnerId"].get<int>();
        res.loserId = d["loserId"].get<int>();
        res.isDraw = d["isDraw"].get<bool>();
        res.p1Score = d.contains("p1Score") ? d["p1Score"].get<int>() : 0;
        res.p2Score = d.contains("p2Score") ? d["p2Score"].get<int>() : 0;
        res.summary = d.contains("summary") ? d["summary"].get<std::string>() : "";
        res.details = d.contains("details") ? d["details"] : json::object();

        return BridgeResult<ScoreValidationResult>::ok(res, execRes.diagnosticLog);
    } catch (const std::exception& e) {
        return BridgeResult<ScoreValidationResult>::fail("Score validation parse failure: " + std::string(e.what()));
    }
}

BridgeResult<bool> PythonEngineBridge::recordResult(
    Tournament& tournament,
    int matchId,
    int winnerId,
    int loserId,
    bool isDraw,
    const json& scoreData
) {
    json payload = json::object();
    payload["tournament"] = tournamentToJson(tournament);
    payload["matchId"] = matchId;
    payload["winnerId"] = winnerId;
    payload["loserId"] = loserId;
    payload["isDraw"] = isDraw;
    if (!scoreData.empty()) {
        payload["scoreData"] = scoreData;
    }

    auto execRes = executeCommand("record", payload);
    if (!execRes.success) {
        return BridgeResult<bool>::fail(execRes.errorMessage, execRes.exitCode, execRes.diagnosticLog);
    }

    try {
        json resp = json::parse(execRes.data.value());
        if (!resp["success"].get<bool>()) {
            return BridgeResult<bool>::fail(resp["error"].get<std::string>());
        }

        const json& data = resp["data"];
        const json& updatedTourn = data["tournament"];

        // Verify ID, participant, and match invariants before mutation
        if (!verifyTournamentConsistency(tournament, updatedTourn)) {
            return BridgeResult<bool>::fail("Tournament consistency check failed in record response; state preserved.");
        }

        // Transactional commit
        tournament.getRounds() = roundsFromJson(updatedTourn["rounds"]);
        if (updatedTourn.contains("standings")) {
            tournament.getStandings() = standingsFromJson(updatedTourn["standings"]);
        }

        return BridgeResult<bool>::ok(true, execRes.diagnosticLog);
    } catch (const std::exception& e) {
        return BridgeResult<bool>::fail("Record result parse error: " + std::string(e.what()));
    }
}

BridgeResult<std::vector<Standing>> PythonEngineBridge::getStandings(const Tournament& tournament) {
    json payload = json::object();
    payload["tournament"] = tournamentToJson(tournament);

    auto execRes = executeCommand("standings", payload);
    if (!execRes.success) {
        return BridgeResult<std::vector<Standing>>::fail(execRes.errorMessage, execRes.exitCode, execRes.diagnosticLog);
    }

    try {
        json resp = json::parse(execRes.data.value());
        if (!resp["success"].get<bool>()) {
            return BridgeResult<std::vector<Standing>>::fail(resp["error"].get<std::string>());
        }

        auto standings = standingsFromJson(resp["data"]["standings"]);
        return BridgeResult<std::vector<Standing>>::ok(standings, execRes.diagnosticLog);
    } catch (const std::exception& e) {
        return BridgeResult<std::vector<Standing>>::fail("Standings parse error: " + std::string(e.what()));
    }
}

BridgeResult<json> PythonEngineBridge::scheduleMatches(
    const Tournament& tournament,
    const json& venuesJson,
    const json& rulesJson
) {
    json payload = json::object();
    payload["tournament"] = tournamentToJson(tournament);
    payload["venues"] = venuesJson;
    payload["rules"] = rulesJson;

    auto execRes = executeCommand("schedule", payload);
    if (!execRes.success) {
        return BridgeResult<json>::fail(execRes.errorMessage, execRes.exitCode, execRes.diagnosticLog);
    }

    try {
        json resp = json::parse(execRes.data.value());
        if (!resp["success"].get<bool>()) {
            return BridgeResult<json>::fail(resp["error"].get<std::string>());
        }

        return BridgeResult<json>::ok(resp["data"]["scheduleResult"], execRes.diagnosticLog);
    } catch (const std::exception& e) {
        return BridgeResult<json>::fail("Schedule parse error: " + std::string(e.what()));
    }
}
