#ifndef ROUND_H
#define ROUND_H

#include <string>
#include <vector>

#include "Match.h"


class Round {

private:

    int roundId;
    int tournamentId;

    int roundNumber;
    std::string roundName;

    std::vector<Match> matches;


public:

    Round(
        int roundId,
        int tournamentId,
        int roundNumber,
        const std::string& roundName
    )
        : roundId(roundId),
          tournamentId(tournamentId),
          roundNumber(roundNumber),
          roundName(roundName) {}


    int getRoundId() const {
        return roundId;
    }

    int getTournamentId() const {
        return tournamentId;
    }

    int getRoundNumber() const {
        return roundNumber;
    }

    std::string getRoundName() const {
        return roundName;
    }


    void addMatch(const Match& match) {
        matches.push_back(match);
    }
    

    const std::vector<Match>& getMatches() const {
        return matches;
    }
    std::vector<Match>& getMatches() {
        return matches;
    }
   Match* findMatchById(int matchId) {

    for (Match& match : matches) {

        if (match.getMatchId() == matchId) {
            return &match;
        }
    }

    return nullptr;
} 
};

#endif