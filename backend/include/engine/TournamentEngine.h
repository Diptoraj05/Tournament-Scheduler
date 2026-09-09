#ifndef TOURNAMENT_ENGINE_H
#define TOURNAMENT_ENGINE_H

#include <vector>

#include "../models/Tournament.h"
#include "../models/Round.h"
#include "../models/Match.h"

class TournamentEngine {
public:

    std::vector<Round> generateFixtures(
        const Tournament& tournament
    );

    std::vector<Round> generateKnockout(
        const Tournament& tournament
    );

    std::vector<Round> generateRoundRobin(
        const Tournament& tournament
    );

private:

    int nextPowerOfTwo(int n) const;

    std::vector<Participant*> seedParticipants(
        const Tournament& tournament
    ) const;
};

#endif