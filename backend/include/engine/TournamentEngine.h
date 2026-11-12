#ifndef TOURNAMENT_ENGINE_H
#define TOURNAMENT_ENGINE_H

#include <vector>

#include "../models/Tournament.h"
#include "../models/Participant.h"
#include "../models/Round.h"
#include "../models/Group.h"

class TournamentEngine {

public:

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

};

#endif