#ifndef TOURNAMENT_RULES_H
#define TOURNAMENT_RULES_H

enum class TournamentFormat {
    SINGLE_ELIMINATION,
    ROUND_ROBIN,
    GROUP_KNOCKOUT,
    DOUBLE_ELIMINATION,
    SWISS
};

enum class MatchFormat {
    BEST_OF_1,
    BEST_OF_3,
    BEST_OF_5
};

enum class SeedingMethod {
    RANKING,
    MANUAL,
    RANDOM,
    HYBRID
};

enum class ByePolicy {
    HIGHEST_SEEDS,
    RANDOM,
    BALANCED
};

enum class TieBreakMethod {
    HEAD_TO_HEAD,
    GAME_DIFFERENCE,
    POINT_DIFFERENCE,
    TOTAL_POINTS
};


class TournamentRules {

private:

    TournamentFormat format;
    MatchFormat matchFormat;

    int pointsPerGame;
    int winBy;
    int maximumPoints;

    SeedingMethod seedingMethod;
    ByePolicy byePolicy;

    int restMinutes;
    int matchDurationMinutes;

    TieBreakMethod tieBreakMethod;
    int numberOfGroups;
    int qualifiersPerGroup;

public:

    TournamentRules(
    TournamentFormat format,
    MatchFormat matchFormat,
    int pointsPerGame,
    int winBy,
    int maximumPoints,
    SeedingMethod seedingMethod,
    ByePolicy byePolicy,
    int restMinutes,
    int matchDurationMinutes,
    TieBreakMethod tieBreakMethod,
    int numberOfGroups = 0,
    int qualifiersPerGroup = 0
)
    : format(format),
      matchFormat(matchFormat),
      pointsPerGame(pointsPerGame),
      winBy(winBy),
      maximumPoints(maximumPoints),
      seedingMethod(seedingMethod),
      byePolicy(byePolicy),
      restMinutes(restMinutes),
      matchDurationMinutes(matchDurationMinutes),
      tieBreakMethod(tieBreakMethod),
      numberOfGroups(numberOfGroups),
      qualifiersPerGroup(qualifiersPerGroup) {}


    TournamentFormat getFormat() const {
        return format;
    }

    MatchFormat getMatchFormat() const {
        return matchFormat;
    }

    int getPointsPerGame() const {
        return pointsPerGame;
    }

    int getWinBy() const {
        return winBy;
    }

    int getMaximumPoints() const {
        return maximumPoints;
    }

    SeedingMethod getSeedingMethod() const {
        return seedingMethod;
    }

    ByePolicy getByePolicy() const {
        return byePolicy;
    }

    int getRestMinutes() const {
        return restMinutes;
    }

    int getMatchDurationMinutes() const {
        return matchDurationMinutes;
    }

    TieBreakMethod getTieBreakMethod() const {
        return tieBreakMethod;
    }

    int getNumberOfGroups() const {
        return numberOfGroups;
    }

    int getQualifiersPerGroup() const {
        return qualifiersPerGroup;
    }
};

#endif