#ifndef TOURNAMENT_ENGINE_H
#define TOURNAMENT_ENGINE_H

#include <vector>

#include "../models/Tournament.h"
#include "../models/Round.h"
#include "../models/Match.h"

class TournamentEngine {

public:

    // Generate fixtures according to tournament format
    std::vector<Round> generateFixtures(
        const Tournament& tournament
    );

    // Generate single-elimination knockout
    std::vector<Round> generateKnockout(
        const Tournament& tournament
    );

    // Generate round-robin tournament
    std::vector<Round> generateRoundRobin(
        const Tournament& tournament
    );

    // Record the winner of a completed match
    bool recordResult(
        std::vector<Round>& rounds,
        int matchId,
        int winnerId
    );

private:

    // Find the next power of 2
    int nextPowerOfTwo(int n) const;

    // Sort participants according to ranking
    std::vector<Participant*> seedParticipants(
        const Tournament& tournament
    ) const;

    // Generate proper seed positions
    std::vector<int> generateSeedPositions(
        int bracketSize
    ) const;

    // Move winner into the next round
    void propagateWinner(
        std::vector<Round>& rounds,
        int completedMatchId,
        int winnerId
    ) const;
};

#endif