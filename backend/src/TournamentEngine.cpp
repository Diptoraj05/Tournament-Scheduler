#include "../include/engine/TournamentEngine.h"
#include<algorithm>
std::vector<Round> TournamentEngine::generateFixtures(
    const Tournament& tournament
) {
    switch (tournament.getRules().getFormat()) {

        case TournamentFormat::SINGLE_ELIMINATION:
            return generateKnockout(tournament);

        case TournamentFormat::ROUND_ROBIN:
            return generateRoundRobin(tournament);

        default:
            return {};
    }
}


std::vector<Round> TournamentEngine::generateKnockout(
    const Tournament& tournament
) {
    return {};
}


std::vector<Round> TournamentEngine::generateRoundRobin(
    const Tournament& tournament
) {
    return {};
}
int TournamentEngine::nextPowerOfTwo(int n) const {

    int power = 1;

    while (power < n) {
        power *= 2;
    }

    return power;
}

std::vector<Participant*> TournamentEngine::seedParticipants(
    const Tournament& tournament
) const {

    std::vector<Participant*> seeded =
        tournament.getParticipants();

    std::sort(
        seeded.begin(),
        seeded.end(),
        [](Participant* a, Participant* b) {

            return a->getRankingValue()
                 < b->getRankingValue();
        }
    );

    return seeded;
}