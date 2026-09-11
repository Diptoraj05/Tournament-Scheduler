#ifndef BADMINTON_MATCH_H
#define BADMINTON_MATCH_H

#include <vector>
#include "BadmintonRules.h"

struct BadmintonGame {
    int score1;
    int score2;
    int winner;

    BadmintonGame()
        : score1(0), score2(0), winner(-1) {}
};

class BadmintonMatch {
private:
    int participant1Id;
    int participant2Id;

    std::vector<BadmintonGame> games;

    int matchWinner;

    BadmintonRules rules;

public:
    BadmintonMatch(int p1, int p2)
        : participant1Id(p1),
          participant2Id(p2),
          matchWinner(-1) {}

    bool addGameResult(int score1, int score2);

    int getMatchWinner() const {
        return matchWinner;
    }

    const std::vector<BadmintonGame>& getGames() const {
        return games;
    }

    bool isMatchFinished() const {
        return matchWinner != -1;
    }
};

#endif