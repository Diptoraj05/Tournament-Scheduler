#ifndef STANDING_H
#define STANDING_H

#include <map>

class Standing {
private:
    int participantId;

    int matchesPlayed;
    int wins;
    int losses;
    int draws;
    double points;

    int gamesWon;
    int gamesLost;

    int pointsScored;
    int pointsConceded;

    // Stores the number of times this participant
    // has defeated each opponent.
    std::map<int, int> headToHeadWins;

public:
    Standing(int participantId)
        : participantId(participantId),
          matchesPlayed(0),
          wins(0),
          losses(0),
          draws(0),
          points(0.0),
          gamesWon(0),
          gamesLost(0),
          pointsScored(0),
          pointsConceded(0) {}

    int getParticipantId() const {
        return participantId;
    }

    int getMatchesPlayed() const {
        return matchesPlayed;
    }

    int getWins() const {
        return wins;
    }

    int getLosses() const {
        return losses;
    }

    int getDraws() const {
        return draws;
    }

    double getPoints() const {
        return points;
    }

    int getGamesWon() const {
        return gamesWon;
    }

    int getGamesLost() const {
        return gamesLost;
    }

    int getPointsScored() const {
        return pointsScored;
    }

    int getPointsConceded() const {
        return pointsConceded;
    }

    void recordWin(double winPoints = 1.0) {
        matchesPlayed++;
        wins++;
        points += winPoints;
    }

    void recordLoss() {
        matchesPlayed++;
        losses++;
    }

    void recordDraw(double drawPoints = 0.5) {
        matchesPlayed++;
        draws++;
        points += drawPoints;
    }

    void addGames(int won, int lost) {
        gamesWon += won;
        gamesLost += lost;
    }

    void addPoints(int scored, int conceded) {
        pointsScored += scored;
        pointsConceded += conceded;
    }

    // Record one head-to-head win against an opponent.
    void recordHeadToHeadWin(int opponentId) {
        headToHeadWins[opponentId]++;
    }

    // Return the number of head-to-head wins
    // against a specific opponent.
    int getHeadToHeadWins(int opponentId) const {
        auto it = headToHeadWins.find(opponentId);

        if (it != headToHeadWins.end()) {
            return it->second;
        }

        return 0;
    }

    int getGameDifference() const {
        return gamesWon - gamesLost;
    }

    int getPointDifference() const {
        return pointsScored - pointsConceded;
    }
};

#endif