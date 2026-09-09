#include <iostream>
#include "include/models/Player.h"
#include "include/models/Tournament.h"
#include "include/engine/TournamentEngine.h"

int main() {

    TournamentRules rules(
        TournamentFormat::SINGLE_ELIMINATION,
        MatchFormat::BEST_OF_3,
        21,
        2,
        30,
        SeedingMethod::RANKING,
        ByePolicy::HIGHEST_SEEDS,
        10,
        30,
        TieBreakMethod::HEAD_TO_HEAD
    );

    Tournament tournament(
        1,
        "IEM Badminton Championship",
        "Badminton",
        "Men's Singles",
        rules
    );

    Player p1(101, "Rahul", 1, 95.0);
    Player p2(102, "Amit", 2, 90.0);
    Player p3(103, "Rohan", 3, 85.0);

    tournament.addParticipant(&p1);
    tournament.addParticipant(&p2);
    tournament.addParticipant(&p3);

    TournamentEngine engine;

    std::vector<Round> rounds =
        engine.generateFixtures(tournament);

    std::cout << "Tournament Engine Test\n";
    std::cout << "----------------------\n";

    std::cout << "Tournament: "
              << tournament.getName() << "\n";

    std::cout << "Participants: "
              << tournament.getParticipants().size() << "\n";

    std::cout << "Generated Rounds: "
              << rounds.size() << "\n";

    return 0;
}