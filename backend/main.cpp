#include <iostream>

#include "include/models/TournamentRules.h"

int main() {

    TournamentRules rules(
        TournamentFormat::SINGLE_ELIMINATION,
        MatchFormat::BEST_OF_3,
        21,
        2,
        30,
        SeedingMethod::RANKING,
        ByePolicy::HIGHEST_SEEDS,
        15,
        40,
        TieBreakMethod::HEAD_TO_HEAD
    );

    std::cout << "TOURNAMENT RULES\n";

    std::cout << "Points per game: "
              << rules.getPointsPerGame() << "\n";

    std::cout << "Win by: "
              << rules.getWinBy() << "\n";

    std::cout << "Maximum points: "
              << rules.getMaximumPoints() << "\n";

    std::cout << "Rest time: "
              << rules.getRestMinutes() << " minutes\n";

    std::cout << "Match duration: "
              << rules.getMatchDurationMinutes() << " minutes\n";

    return 0;
}