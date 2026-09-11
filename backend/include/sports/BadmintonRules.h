#ifndef BADMINTON_RULES_H
#define BADMINTON_RULES_H

class BadmintonRules {
private:
    int pointsToWin;
    int winBy;
    int maximumPoints;
    int gamesToWin;

public:
    BadmintonRules()
        : pointsToWin(21),
          winBy(2),
          maximumPoints(30),
          gamesToWin(2) {}

    int getPointsToWin() const {
        return pointsToWin;
    }

    int getWinBy() const {
        return winBy;
    }

    int getMaximumPoints() const {
        return maximumPoints;
    }

    int getGamesToWin() const {
        return gamesToWin;
    }

    bool isGameFinished(int score1, int score2) const {
        if (score1 < pointsToWin && score2 < pointsToWin) {
            return false;
        }

        // Maximum score reached
        if (score1 == maximumPoints || score2 == maximumPoints) {
            return true;
        }

        // Win by 2
        if (score1 >= pointsToWin || score2 >= pointsToWin) {
            return (score1 - score2 >= winBy ||
                    score2 - score1 >= winBy);
        }

        return false;
    }

    int getGameWinner(int score1, int score2) const {
        if (!isGameFinished(score1, score2)) {
            return -1;
        }

        if (score1 > score2) {
            return 1;
        }

        if (score2 > score1) {
            return 2;
        }

        return -1;
    }
};

#endif