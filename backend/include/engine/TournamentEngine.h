#ifndef TOURNAMENT_ENGINE_H
#define TOURNAMENT_ENGINE_H

#include <vector>

#include "../models/Tournament.h"
#include "../models/Participant.h"
#include "../models/Round.h"
#include "../models/Group.h"

class PythonEngineBridge;

class TournamentEngine {

private:
    PythonEngineBridge* bridge_ = nullptr;

public:
    TournamentEngine(PythonEngineBridge* bridge = nullptr) : bridge_(bridge) {}

    void setBridge(PythonEngineBridge* bridge) {
        bridge_ = bridge;
    }

    PythonEngineBridge* getBridge() const {
        return bridge_;
    }

    // Generate fixtures according to tournament format
    std::vector<Round> generateFixtures(
        const Tournament& tournament
    );


    // Generate knockout tournament
    std::vector<Round> generateKnockout(
        const Tournament& tournament
    );


    // Generate round-robin tournament
    std::vector<Round> generateRoundRobin(
        const Tournament& tournament
    );

    std::vector<Group> generateGroups(
    const Tournament& tournament
    );

    // Group Stage + Knockout lifecycle
    bool generateGroupStage(
        Tournament& tournament
    );

    bool recordGroupMatchResult(
        Tournament& tournament,
        int matchId,
        int participant1GamesWon,
        int participant2GamesWon,
        int participant1Points,
        int participant2Points,
        bool allowDraw = false
    );

    bool isGroupStageComplete(
        const Tournament& tournament
    ) const;

    std::vector<Participant*> qualifyParticipants(
        const Tournament& tournament
    ) const;

    bool generateKnockoutStage(
        Tournament& tournament
    );

    int getTournamentWinnerId(
        const Tournament& tournament
    ) const;

    // Initialize standings for all participants
    void initializeStandings(
        Tournament& tournament
    );


    // Sort round-robin standings
    void sortStandings(
        Tournament& tournament
    );


    // Record round-robin match result
    bool recordRoundRobinResult(
        Tournament& tournament,
        int matchId,
        int participant1GamesWon,
        int participant2GamesWon,
        int participant1Points,
        int participant2Points
    );


    // Record generic match result
    bool recordResult(
        std::vector<Round>& rounds,
        int matchId,
        int winnerId
    );


    // Record result with tournament state updates and optional sport score validation
    bool recordResult(
        Tournament& tournament,
        int matchId,
        int winnerId,
        int loserId = -1,
        bool isDraw = false,
        const std::string& scoreDataJsonStr = ""
    );


private:

    // Find next power of two
    int nextPowerOfTwo(
        int n
    ) const;


    // Sort participants according to ranking
    std::vector<Participant*> seedParticipants(
        const Tournament& tournament
    ) const;


    // Generate standard knockout seed positions
    std::vector<int> generateSeedPositions(
        int bracketSize
    ) const;


    // Propagate winner to the next round
    void propagateWinner(
        std::vector<Round>& rounds,
        int completedMatchId,
        int winnerId
    ) const;

    // Shared Round Robin generator (reused by both Round Robin and Group Stage)
    std::vector<Round> generateRoundRobinRounds(
        const std::vector<Participant*>& inputParticipants,
        int tournamentId,
        int startingRoundId,
        int startingMatchId,
        const std::string& roundNamePrefix
    ) const;

    // Shared Single Elimination generator from a pre-seeded participant list
    std::vector<Round> generateKnockoutFromSeededParticipants(
        const std::vector<Participant*>& seededParticipants,
        int tournamentId,
        int startingRoundId,
        int startingMatchId,
        const std::string& roundNamePrefix
    ) const;

    // Shared deterministic standings sorter
    static void sortStandingsList(
        std::vector<Standing>& standings,
        TieBreakMethod tieBreak
    );

    static bool sportAllowsDraws(
        const std::string& sport
    );

    static bool updateMatchInRounds(
        std::vector<Round>& rounds,
        int matchId,
        int winnerId,
        MatchStatus status
    );

};

#endif