/**
 * JSON CLI entrypoint wrapping the native C++ TournamentEngine without modifying
 * existing C++ engine algorithms or models.
 *
 * Commands (JSON read from STDIN, JSON emitted to STDOUT):
 *   TournamentEngineCli generate
 *   TournamentEngineCli record
 *   TournamentEngineCli standings
 */

#include <iostream>
#include <map>
#include <memory>
#include <sstream>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>

#include <nlohmann/json.hpp>

#include "include/engine/TournamentEngine.h"
#include "include/integration/PythonEngineBridge.h"
#include "include/models/Group.h"
#include "include/models/Match.h"
#include "include/models/Participant.h"
#include "include/models/Player.h"
#include "include/models/Round.h"
#include "include/models/Standing.h"
#include "include/models/Team.h"
#include "include/models/Tournament.h"
#include "include/models/TournamentRules.h"

using json = nlohmann::json;

namespace {

void emitSuccess(const json& data) {
    json resp = {
        {"success", true},
        {"data", data}
    };
    std::cout << resp.dump(2) << std::endl;
}

int emitError(const std::string& message, const std::string& code, int exitCode = 1) {
    json resp = {
        {"success", false},
        {"error", message},
        {"code", code},
        {"details", json::object()}
    };
    std::cout << resp.dump(2) << std::endl;
    return exitCode;
}

TournamentFormat parseFormat(const std::string& s) {
    if (s == "SINGLE_ELIMINATION") return TournamentFormat::SINGLE_ELIMINATION;
    if (s == "ROUND_ROBIN") return TournamentFormat::ROUND_ROBIN;
    if (s == "GROUP_KNOCKOUT") return TournamentFormat::GROUP_KNOCKOUT;
    if (s == "DOUBLE_ELIMINATION") return TournamentFormat::DOUBLE_ELIMINATION;
    if (s == "SWISS") return TournamentFormat::SWISS;
    throw std::invalid_argument("Unknown tournament format: " + s);
}

std::string formatToString(TournamentFormat f) {
    switch (f) {
        case TournamentFormat::SINGLE_ELIMINATION: return "SINGLE_ELIMINATION";
        case TournamentFormat::ROUND_ROBIN: return "ROUND_ROBIN";
        case TournamentFormat::GROUP_KNOCKOUT: return "GROUP_KNOCKOUT";
        case TournamentFormat::DOUBLE_ELIMINATION: return "DOUBLE_ELIMINATION";
        case TournamentFormat::SWISS: return "SWISS";
    }
    return "SINGLE_ELIMINATION";
}

MatchFormat parseMatchFormat(const std::string& s) {
    if (s == "BEST_OF_1") return MatchFormat::BEST_OF_1;
    if (s == "BEST_OF_3") return MatchFormat::BEST_OF_3;
    if (s == "BEST_OF_5") return MatchFormat::BEST_OF_5;
    return MatchFormat::BEST_OF_3;
}

std::string matchFormatToString(MatchFormat mf) {
    switch (mf) {
        case MatchFormat::BEST_OF_1: return "BEST_OF_1";
        case MatchFormat::BEST_OF_3: return "BEST_OF_3";
        case MatchFormat::BEST_OF_5: return "BEST_OF_5";
    }
    return "BEST_OF_3";
}

SeedingMethod parseSeeding(const std::string& s) {
    if (s == "MANUAL") return SeedingMethod::MANUAL;
    if (s == "RANDOM") return SeedingMethod::RANDOM;
    if (s == "HYBRID") return SeedingMethod::HYBRID;
    return SeedingMethod::RANKING;
}

std::string seedingToString(SeedingMethod m) {
    switch (m) {
        case SeedingMethod::RANKING: return "RANKING";
        case SeedingMethod::MANUAL: return "MANUAL";
        case SeedingMethod::RANDOM: return "RANDOM";
        case SeedingMethod::HYBRID: return "HYBRID";
    }
    return "RANKING";
}

ByePolicy parseByePolicy(const std::string& s) {
    if (s == "RANDOM") return ByePolicy::RANDOM;
    if (s == "BALANCED") return ByePolicy::BALANCED;
    return ByePolicy::HIGHEST_SEEDS;
}

std::string byePolicyToString(ByePolicy b) {
    switch (b) {
        case ByePolicy::HIGHEST_SEEDS: return "HIGHEST_SEEDS";
        case ByePolicy::RANDOM: return "RANDOM";
        case ByePolicy::BALANCED: return "BALANCED";
    }
    return "HIGHEST_SEEDS";
}

struct UnsupportedTieBreakError : public std::invalid_argument {
    using std::invalid_argument::invalid_argument;
};

TieBreakMethod parseTieBreak(const std::string& s) {
    if (s == "HEAD_TO_HEAD") return TieBreakMethod::HEAD_TO_HEAD;
    if (s == "GAME_DIFFERENCE") return TieBreakMethod::GAME_DIFFERENCE;
    if (s == "POINT_DIFFERENCE") return TieBreakMethod::POINT_DIFFERENCE;
    if (s == "TOTAL_POINTS") return TieBreakMethod::TOTAL_POINTS;
    if (s == "BUCHHOLZ" || s == "SONNEBORN_BERGER") {
        throw UnsupportedTieBreakError(
            "TieBreakMethod '" + s + "' is Swiss-only in Python engine and not supported in native C++ TournamentEngine."
        );
    }
    return TieBreakMethod::POINT_DIFFERENCE;
}

std::string tieBreakToString(TieBreakMethod t) {
    switch (t) {
        case TieBreakMethod::HEAD_TO_HEAD: return "HEAD_TO_HEAD";
        case TieBreakMethod::GAME_DIFFERENCE: return "GAME_DIFFERENCE";
        case TieBreakMethod::POINT_DIFFERENCE: return "POINT_DIFFERENCE";
        case TieBreakMethod::TOTAL_POINTS: return "TOTAL_POINTS";
    }
    return "POINT_DIFFERENCE";
}

TournamentStatus parseTournamentStatus(const std::string& s) {
    if (s == "DRAFT") return TournamentStatus::DRAFT;
    if (s == "REGISTRATION_OPEN") return TournamentStatus::REGISTRATION_OPEN;
    if (s == "REGISTRATION_CLOSED") return TournamentStatus::REGISTRATION_CLOSED;
    if (s == "ONGOING") return TournamentStatus::ONGOING;
    if (s == "COMPLETED") return TournamentStatus::COMPLETED;
    if (s == "CANCELLED") return TournamentStatus::CANCELLED;
    return TournamentStatus::DRAFT;
}

std::string tournamentStatusToString(TournamentStatus s) {
    switch (s) {
        case TournamentStatus::DRAFT: return "DRAFT";
        case TournamentStatus::REGISTRATION_OPEN: return "REGISTRATION_OPEN";
        case TournamentStatus::REGISTRATION_CLOSED: return "REGISTRATION_CLOSED";
        case TournamentStatus::ONGOING: return "ONGOING";
        case TournamentStatus::COMPLETED: return "COMPLETED";
        case TournamentStatus::CANCELLED: return "CANCELLED";
    }
    return "DRAFT";
}

MatchStatus parseMatchStatus(const std::string& s) {
    if (s == "SCHEDULED") return MatchStatus::SCHEDULED;
    if (s == "LIVE") return MatchStatus::LIVE;
    if (s == "COMPLETED") return MatchStatus::COMPLETED;
    if (s == "POSTPONED") return MatchStatus::POSTPONED;
    if (s == "CANCELLED") return MatchStatus::CANCELLED;
    return MatchStatus::PENDING;
}

std::string matchStatusToString(MatchStatus s) {
    switch (s) {
        case MatchStatus::PENDING: return "PENDING";
        case MatchStatus::SCHEDULED: return "SCHEDULED";
        case MatchStatus::LIVE: return "LIVE";
        case MatchStatus::COMPLETED: return "COMPLETED";
        case MatchStatus::POSTPONED: return "POSTPONED";
        case MatchStatus::CANCELLED: return "CANCELLED";
    }
    return "PENDING";
}

struct DeserializedTournament {
    std::vector<std::unique_ptr<Participant>> participantOwners;
    std::unique_ptr<Tournament> tournament;
    json originalRulesJson;
    std::unordered_map<int, json> matchScoreData;
};

Standing parseStandingFromJson(const json& sj) {
    int pId = sj.value("participantId", 0);
    Standing s(pId);

    int wins = sj.value("wins", 0);
    int losses = sj.value("losses", 0);
    int draws = sj.value("draws", 0);
    double targetPoints = sj.value("points", static_cast<double>(wins) + 0.5 * static_cast<double>(draws));

    for (int d = 0; d < draws; ++d) {
        s.recordDraw(0.5);
    }
    double remainingForWins = targetPoints - s.getPoints();
    if (wins > 0) {
        double perWin = remainingForWins / static_cast<double>(wins);
        for (int w = 0; w < wins; ++w) {
            s.recordWin(perWin);
        }
    }
    for (int l = 0; l < losses; ++l) {
        s.recordLoss();
    }

    s.addGames(sj.value("gamesWon", 0), sj.value("gamesLost", 0));
    s.addPoints(sj.value("pointsScored", 0), sj.value("pointsConceded", 0));

    if (sj.contains("headToHeadWins") && sj["headToHeadWins"].is_object()) {
        for (auto it = sj["headToHeadWins"].begin(); it != sj["headToHeadWins"].end(); ++it) {
            int oppId = std::stoi(it.key());
            int count = it.value().get<int>();
            for (int c = 0; c < count; ++c) {
                s.recordHeadToHeadWin(oppId);
            }
        }
    }
    return s;
}

Round parseRoundFromJson(const json& rj, std::unordered_map<int, json>& scoreDataOut) {
    int rId = rj.value("roundId", 1);
    int tId = rj.value("tournamentId", 1);
    int rNum = rj.value("roundNumber", 1);
    std::string rName = rj.value("roundName", "Round " + std::to_string(rNum));
    Round round(rId, tId, rNum, rName);

    if (rj.contains("matches") && rj["matches"].is_array()) {
        for (const auto& mj : rj["matches"]) {
            int mId = mj.value("matchId", 1);
            int mRoundId = mj.value("roundId", rId);
            int mNum = mj.value("matchNumber", 1);
            Match m(mId, mRoundId, mNum);
            m.setParticipant1Id(mj.value("participant1Id", -1));
            m.setParticipant2Id(mj.value("participant2Id", -1));
            m.setSourceMatch1Id(mj.value("sourceMatch1Id", -1));
            m.setSourceMatch2Id(mj.value("sourceMatch2Id", -1));
            m.setWinnerId(mj.value("winnerId", -1));
            m.setStatus(parseMatchStatus(mj.value("status", std::string("PENDING"))));
            if (mj.contains("scoreData") && mj["scoreData"].is_object()) {
                scoreDataOut[mId] = mj["scoreData"];
            }
            round.addMatch(m);
        }
    }
    return round;
}

DeserializedTournament deserializeTournament(const json& tj) {
    DeserializedTournament out;
    const json rulesJson = tj.value("rules", json::object());
    out.originalRulesJson = rulesJson;

    TournamentRules rules(
        parseFormat(rulesJson.value("format", std::string("SINGLE_ELIMINATION"))),
        parseMatchFormat(rulesJson.value("matchFormat", std::string("BEST_OF_3"))),
        rulesJson.value("pointsPerGame", 21),
        rulesJson.value("winBy", 2),
        rulesJson.value("maximumPoints", 30),
        parseSeeding(rulesJson.value("seedingMethod", std::string("RANKING"))),
        parseByePolicy(rulesJson.value("byePolicy", std::string("HIGHEST_SEEDS"))),
        rulesJson.value("restMinutes", 30),
        rulesJson.value("matchDurationMinutes", 45),
        parseTieBreak(rulesJson.value("tieBreakMethod", std::string("POINT_DIFFERENCE"))),
        rulesJson.value("numberOfGroups", 0),
        rulesJson.value("qualifiersPerGroup", 0)
    );

    out.tournament = std::make_unique<Tournament>(
        tj.value("tournamentId", 1),
        tj.value("name", std::string("Tournament")),
        tj.value("sport", std::string("Badminton")),
        tj.value("category", std::string("Open")),
        rules
    );
    out.tournament->setStatus(parseTournamentStatus(tj.value("status", std::string("DRAFT"))));

    if (tj.contains("participants") && tj["participants"].is_array()) {
        for (const auto& pj : tj["participants"]) {
            int pId = pj.value("id", 0);
            std::string pName = pj.value("name", std::string("Participant"));
            std::string pType = pj.value("type", std::string("PLAYER"));
            if (pType == "TEAM") {
                std::vector<int> memberIds;
                if (pj.contains("memberIds") && pj["memberIds"].is_array()) {
                    for (const auto& mid : pj["memberIds"]) {
                        memberIds.push_back(mid.get<int>());
                    }
                }
                auto ptr = std::make_unique<Team>(pId, pName, memberIds);
                out.tournament->addParticipant(ptr.get());
                out.participantOwners.push_back(std::move(ptr));
            } else {
                int ranking = pj.contains("ranking")
                    ? pj["ranking"].get<int>()
                    : static_cast<int>(pj.value("rankingValue", 0.0));
                double rating = pj.value("rating", 0.0);
                auto ptr = std::make_unique<Player>(pId, pName, ranking, rating);
                out.tournament->addParticipant(ptr.get());
                out.participantOwners.push_back(std::move(ptr));
            }
        }
    }

    if (tj.contains("rounds") && tj["rounds"].is_array()) {
        for (const auto& rj : tj["rounds"]) {
            out.tournament->addRound(parseRoundFromJson(rj, out.matchScoreData));
        }
    }

    if (tj.contains("standings") && tj["standings"].is_array()) {
        for (const auto& sj : tj["standings"]) {
            out.tournament->getStandings().push_back(parseStandingFromJson(sj));
        }
    }

    if (tj.contains("groups") && tj["groups"].is_array()) {
        for (const auto& gj : tj["groups"]) {
            Group g(gj.value("groupId", 1), gj.value("groupName", std::string("Group")));
            if (gj.contains("participants") && gj["participants"].is_array()) {
                for (const auto& pj : gj["participants"]) {
                    int pid = pj.value("id", -1);
                    if (Participant* found = out.tournament->findParticipantById(pid)) {
                        g.addParticipant(found);
                    }
                }
            }
            if (gj.contains("rounds") && gj["rounds"].is_array()) {
                for (const auto& rj : gj["rounds"]) {
                    g.addRound(parseRoundFromJson(rj, out.matchScoreData));
                }
            }
            if (gj.contains("standings") && gj["standings"].is_array()) {
                for (const auto& sj : gj["standings"]) {
                    g.addStanding(parseStandingFromJson(sj));
                }
            }
            out.tournament->addGroup(g);
        }
    }

    return out;
}

json serializeMatch(
    const Match& m,
    const Round& parentRound,
    TournamentFormat fmt,
    const std::unordered_map<int, json>& scoreDataMap
) {
    int p1 = m.getParticipant1Id();
    int p2 = m.getParticipant2Id();
    int winner = m.getWinnerId();
    MatchStatus status = m.getStatus();

    bool isBye =
        (parentRound.getRoundNumber() == 1 || fmt == TournamentFormat::ROUND_ROBIN) &&
        status == MatchStatus::COMPLETED &&
        winner != -1 &&
        ((p1 == -1) != (p2 == -1));

    int loserId = -1;
    if (status == MatchStatus::COMPLETED && winner != -1 && !isBye) {
        if (winner == p1) loserId = p2;
        else if (winner == p2) loserId = p1;
    }

    json scoreData = json::object();
    auto sdIt = scoreDataMap.find(m.getMatchId());
    if (sdIt != scoreDataMap.end()) {
        scoreData = sdIt->second;
    }

    std::string bracketType = (fmt == TournamentFormat::ROUND_ROBIN) ? "ROUND_ROBIN" : "MAIN";

    return {
        {"matchId", m.getMatchId()},
        {"roundId", m.getRoundId()},
        {"matchNumber", m.getMatchNumber()},
        {"participant1Id", p1},
        {"participant2Id", p2},
        {"sourceMatch1Id", m.getSourceMatch1Id()},
        {"sourceMatch2Id", m.getSourceMatch2Id()},
        {"winnerId", winner},
        {"loserId", loserId},
        {"status", matchStatusToString(status)},
        {"bracketType", bracketType},
        {"winnerDestinationMatchId", -1},
        {"loserDestinationMatchId", -1},
        {"loserDestinationSlot", 1},
        {"isBye", isBye},
        {"scoreData", scoreData}
    };
}

json serializeStanding(const Standing& s) {
    json h2h = json::object();
    // Standing.h does not expose the raw map directly, only query by opponentId;
    // collect H2H entries on the server or scan if needed—Wait: we can query participant IDs from tournament!
    return {
        {"participantId", s.getParticipantId()},
        {"matchesPlayed", s.getMatchesPlayed()},
        {"wins", s.getWins()},
        {"losses", s.getLosses()},
        {"draws", s.getDraws()},
        {"points", s.getPoints()},
        {"gamesWon", s.getGamesWon()},
        {"gamesLost", s.getGamesLost()},
        {"pointsScored", s.getPointsScored()},
        {"pointsConceded", s.getPointsConceded()},
        {"gameDifference", s.getGameDifference()},
        {"pointDifference", s.getPointDifference()},
        {"headToHeadWins", h2h},
        {"opponentsPlayed", json::array()},
        {"byeCount", 0},
        {"buchholzScore", 0.0},
        {"sonnebornBergerScore", 0.0}
    };
}

json serializeStandingWithH2H(const Standing& s, const Tournament& t) {
    json sj = serializeStanding(s);
    json h2h = json::object();
    for (const Participant* p : t.getParticipants()) {
        if (!p || p->getId() == s.getParticipantId()) continue;
        int winsAgainst = s.getHeadToHeadWins(p->getId());
        if (winsAgainst > 0) {
            h2h[std::to_string(p->getId())] = winsAgainst;
        }
    }
    sj["headToHeadWins"] = h2h;
    return sj;
}

json serializeTournament(const DeserializedTournament& dt) {
    const Tournament& t = *dt.tournament;
    const TournamentRules& r = t.getRules();
    TournamentFormat fmt = r.getFormat();

    json customRules = dt.originalRulesJson.contains("customRules") && dt.originalRulesJson["customRules"].is_object()
        ? dt.originalRulesJson["customRules"]
        : json::object();
    customRules["fixtureOrigin"] = "fastapi-bridge";
    customRules["authoritativeEngine"] = "cpp-native";

    json rulesOut = {
        {"format", formatToString(fmt)},
        {"matchFormat", matchFormatToString(r.getMatchFormat())},
        {"pointsPerGame", r.getPointsPerGame()},
        {"winBy", r.getWinBy()},
        {"maximumPoints", r.getMaximumPoints()},
        {"seedingMethod", seedingToString(r.getSeedingMethod())},
        {"byePolicy", byePolicyToString(r.getByePolicy())},
        {"restMinutes", r.getRestMinutes()},
        {"matchDurationMinutes", r.getMatchDurationMinutes()},
        {"tieBreakMethod", tieBreakToString(r.getTieBreakMethod())},
        {"numberOfGroups", r.getNumberOfGroups()},
        {"qualifiersPerGroup", r.getQualifiersPerGroup()},
        {"swissRounds", dt.originalRulesJson.value("swissRounds", 0)},
        {"allowGrandFinalReset", dt.originalRulesJson.value("allowGrandFinalReset", true)},
        {"pointsForWin", dt.originalRulesJson.value("pointsForWin", 1.0)},
        {"pointsForDraw", dt.originalRulesJson.value("pointsForDraw", 0.5)},
        {"pointsForLoss", dt.originalRulesJson.value("pointsForLoss", 0.0)},
        {"customRules", customRules}
    };

    json participantsOut = json::array();
    for (const Participant* p : t.getParticipants()) {
        if (!p) continue;
        json pj = {
            {"id", p->getId()},
            {"name", p->getName()},
            {"rankingValue", p->getRankingValue()},
            {"type", p->getType() == ParticipantType::PLAYER ? "PLAYER" : "TEAM"}
        };
        if (const auto* pl = dynamic_cast<const Player*>(p)) {
            pj["ranking"] = pl->getRanking();
            pj["rating"] = pl->getRating();
        } else if (const auto* tm = dynamic_cast<const Team*>(p)) {
            pj["memberIds"] = tm->getMemberIds();
        }
        participantsOut.push_back(pj);
    }

    json roundsOut = json::array();
    std::string bracketType = (fmt == TournamentFormat::ROUND_ROBIN) ? "ROUND_ROBIN" : "MAIN";
    for (const Round& rnd : t.getRounds()) {
        json matchesOut = json::array();
        for (const Match& m : rnd.getMatches()) {
            matchesOut.push_back(serializeMatch(m, rnd, fmt, dt.matchScoreData));
        }
        roundsOut.push_back({
            {"roundId", rnd.getRoundId()},
            {"tournamentId", rnd.getTournamentId()},
            {"roundNumber", rnd.getRoundNumber()},
            {"roundName", rnd.getRoundName()},
            {"bracketType", bracketType},
            {"matches", matchesOut}
        });
    }

    json standingsOut = json::array();
    for (const Standing& s : t.getStandings()) {
        standingsOut.push_back(serializeStandingWithH2H(s, t));
    }

    json groupsOut = json::array();
    for (const Group& g : t.getGroups()) {
        json gpOut = json::array();
        for (const Participant* p : g.getParticipants()) {
            if (!p) continue;
            gpOut.push_back({
                {"id", p->getId()},
                {"name", p->getName()},
                {"rankingValue", p->getRankingValue()},
                {"type", p->getType() == ParticipantType::PLAYER ? "PLAYER" : "TEAM"}
            });
        }
        json grOut = json::array();
        for (const Round& rnd : g.getRounds()) {
            json matchesOut = json::array();
            for (const Match& m : rnd.getMatches()) {
                matchesOut.push_back(serializeMatch(m, rnd, TournamentFormat::GROUP_KNOCKOUT, dt.matchScoreData));
            }
            grOut.push_back({
                {"roundId", rnd.getRoundId()},
                {"tournamentId", rnd.getTournamentId()},
                {"roundNumber", rnd.getRoundNumber()},
                {"roundName", rnd.getRoundName()},
                {"bracketType", "GROUP_STAGE"},
                {"matches", matchesOut}
            });
        }
        json gsOut = json::array();
        for (const Standing& s : g.getStandings()) {
            gsOut.push_back(serializeStandingWithH2H(s, t));
        }
        groupsOut.push_back({
            {"groupId", g.getGroupId()},
            {"groupName", g.getGroupName()},
            {"participants", gpOut},
            {"rounds", grOut},
            {"standings", gsOut}
        });
    }

    return {
        {"tournamentId", t.getTournamentId()},
        {"name", t.getName()},
        {"sport", t.getSport()},
        {"category", t.getCategory()},
        {"status", tournamentStatusToString(t.getStatus())},
        {"rules", rulesOut},
        {"participants", participantsOut},
        {"rounds", roundsOut},
        {"standings", standingsOut},
        {"groups", groupsOut}
    };
}

const Match* findConstMatch(const Tournament& t, int matchId) {
    for (const Round& r : t.getRounds()) {
        for (const Match& m : r.getMatches()) {
            if (m.getMatchId() == matchId) return &m;
        }
    }
    return nullptr;
}

bool areAllRoundMatchesComplete(const Tournament& t) {
    if (t.getRounds().empty()) return false;
    for (const Round& r : t.getRounds()) {
        for (const Match& m : r.getMatches()) {
            if (m.getStatus() != MatchStatus::COMPLETED && m.getStatus() != MatchStatus::CANCELLED) {
                return false;
            }
        }
    }
    return true;
}

} // namespace

int main(int argc, char* argv[]) {
    if (argc < 2) {
        return emitError("Usage: TournamentEngineCli <generate|record|standings>", "NO_COMMAND");
    }

    std::string command = argv[1];

    std::ostringstream ss;
    ss << std::cin.rdbuf();
    std::string rawInput = ss.str();
    if (rawInput.empty()) {
        return emitError("Empty JSON payload on STDIN.", "EMPTY_INPUT");
    }

    json payload;
    try {
        payload = json::parse(rawInput);
    } catch (const std::exception& e) {
        return emitError(std::string("Invalid JSON payload: ") + e.what(), "INVALID_JSON");
    }

    if (!payload.is_object() || !payload.contains("tournament") || !payload["tournament"].is_object()) {
        return emitError("Missing required 'tournament' object.", "INVALID_INPUT");
    }

    std::string pythonExe = payload.value("pythonExecutable", std::string("python"));
    PythonEngineBridge bridge(pythonExe, "python_engine/cli.py", 15000);
    TournamentEngine engine(&bridge);

    try {
        DeserializedTournament dt = deserializeTournament(payload["tournament"]);
        Tournament& tournament = *dt.tournament;
        TournamentFormat fmt = tournament.getRules().getFormat();

        if (fmt != TournamentFormat::SINGLE_ELIMINATION && fmt != TournamentFormat::ROUND_ROBIN) {
            return emitError(
                "C++ JSON CLI handles native formats SINGLE_ELIMINATION and ROUND_ROBIN; got " + formatToString(fmt),
                "UNSUPPORTED_FORMAT"
            );
        }

        if (command == "generate") {
            const auto& participants = tournament.getParticipants();
            if (participants.size() < 2) {
                return emitError("At least 2 participants are required to generate fixtures.", "GENERATION_ERROR");
            }
            std::unordered_set<int> seenIds;
            for (const Participant* p : participants) {
                if (!p || !seenIds.insert(p->getId()).second) {
                    return emitError("Duplicate or invalid participant ID detected.", "GENERATION_ERROR");
                }
            }

            tournament.getRounds().clear();
            tournament.getGroups().clear();
            dt.matchScoreData.clear();

            std::vector<Round> rounds = engine.generateFixtures(tournament);
            if (rounds.empty()) {
                return emitError("C++ TournamentEngine generated 0 rounds.", "GENERATION_ERROR");
            }
            tournament.getRounds() = rounds;

            if (fmt == TournamentFormat::ROUND_ROBIN) {
                engine.initializeStandings(tournament);
                engine.sortStandings(tournament);
            } else {
                tournament.getStandings().clear();
            }

            tournament.setStatus(TournamentStatus::ONGOING);
            json tJson = serializeTournament(dt);
            emitSuccess({
                {"tournament", tJson},
                {"rounds", tJson["rounds"]}
            });
            return 0;
        }

        if (command == "record") {
            if (!payload.contains("matchId") || !payload["matchId"].is_number_integer()) {
                return emitError("Missing required integer 'matchId'.", "INVALID_INPUT");
            }
            int matchId = payload["matchId"].get<int>();
            int suppliedWinnerId = payload.value("winnerId", -1);
            int suppliedLoserId = payload.value("loserId", -1);
            bool suppliedDraw = payload.value("isDraw", false);

            json scoreData = json::object();
            std::string scoreDataStr;
            if (payload.contains("scoreData") && payload["scoreData"].is_object() && !payload["scoreData"].empty()) {
                scoreData = payload["scoreData"];
                scoreDataStr = scoreData.dump();
            }

            const Match* beforeMatch = findConstMatch(tournament, matchId);
            if (!beforeMatch) {
                return emitError("Match #" + std::to_string(matchId) + " not found.", "MATCH_NOT_FOUND");
            }
            if (beforeMatch->getStatus() == MatchStatus::COMPLETED) {
                return emitError("Match #" + std::to_string(matchId) + " is already COMPLETED.", "MATCH_ALREADY_COMPLETED");
            }
            if (beforeMatch->getParticipant1Id() == -1 || beforeMatch->getParticipant2Id() == -1) {
                return emitError("Both participants must be assigned before recording results.", "PARTICIPANTS_UNRESOLVED");
            }

            bool ok = false;
            if (scoreDataStr.empty() && fmt == TournamentFormat::ROUND_ROBIN) {
                if (suppliedDraw) {
                    return emitError(
                        "C++ TournamentEngine::recordRoundRobinResult does not allow drawn matches.",
                        "DRAW_NOT_SUPPORTED"
                    );
                }
                int p1 = beforeMatch->getParticipant1Id();
                int p2 = beforeMatch->getParticipant2Id();
                if (suppliedWinnerId == p1) {
                    ok = engine.recordRoundRobinResult(tournament, matchId, 1, 0, 1, 0);
                } else if (suppliedWinnerId == p2) {
                    ok = engine.recordRoundRobinResult(tournament, matchId, 0, 1, 0, 1);
                }
            } else {
                ok = engine.recordResult(
                    tournament,
                    matchId,
                    suppliedWinnerId,
                    suppliedLoserId,
                    suppliedDraw,
                    scoreDataStr
                );
            }

            if (!ok) {
                if (fmt == TournamentFormat::ROUND_ROBIN && suppliedDraw) {
                    return emitError(
                        "Native C++ Round Robin (TournamentEngine::recordRoundRobinResult) does not support drawn matches.",
                        "DRAW_NOT_SUPPORTED"
                    );
                }
                std::string hint = (fmt == TournamentFormat::ROUND_ROBIN)
                    ? "C++ TournamentEngine rejected result (check score validity; note native C++ Round Robin does not support draws)."
                    : "C++ TournamentEngine rejected result (score validation failed or invalid knockout winner).";
                return emitError(hint, "RECORD_FAILED");
            }

            if (!scoreData.empty()) {
                dt.matchScoreData[matchId] = scoreData;
            }

            if (fmt == TournamentFormat::ROUND_ROBIN) {
                engine.sortStandings(tournament);
                if (areAllRoundMatchesComplete(tournament)) {
                    tournament.setStatus(TournamentStatus::COMPLETED);
                }
            } else if (fmt == TournamentFormat::SINGLE_ELIMINATION) {
                if (engine.getTournamentWinnerId(tournament) != -1) {
                    tournament.setStatus(TournamentStatus::COMPLETED);
                }
            }

            const Match* afterMatch = findConstMatch(tournament, matchId);
            int finalWinner = afterMatch ? afterMatch->getWinnerId() : suppliedWinnerId;
            int finalLoser = -1;
            if (afterMatch && finalWinner != -1) {
                finalLoser = (finalWinner == afterMatch->getParticipant1Id())
                    ? afterMatch->getParticipant2Id()
                    : afterMatch->getParticipant1Id();
            }

            json tJson = serializeTournament(dt);
            emitSuccess({
                {"recorded", true},
                {"matchId", matchId},
                {"winnerId", finalWinner},
                {"loserId", finalLoser},
                {"isDraw", false},
                {"tournament", tJson}
            });
            return 0;
        }

        if (command == "standings") {
            if (fmt == TournamentFormat::SINGLE_ELIMINATION) {
                return emitError(
                    "Single Elimination uses bracket progression and does not maintain a standings table in C++ TournamentEngine.",
                    "UNSUPPORTED_FORMAT"
                );
            }
            if (tournament.getStandings().empty()) {
                engine.initializeStandings(tournament);
            }
            engine.sortStandings(tournament);
            json tJson = serializeTournament(dt);
            emitSuccess({
                {"standings", tJson["standings"]},
                {"tournament", tJson}
            });
            return 0;
        }

        return emitError("Unknown command '" + command + "'. Supported: generate, record, standings", "UNKNOWN_COMMAND");
    } catch (const UnsupportedTieBreakError& e) {
        return emitError(e.what(), "UNSUPPORTED_TIEBREAK");
    } catch (const std::exception& e) {
        return emitError(e.what(), "CPP_ENGINE_ERROR");
    }
}
