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

    // Simulate Match 2 result
bool resultRecorded =
    engine.recordResult(
        rounds,
        2,
        102
    );

std::cout << "\nRESULT TEST\n";
std::cout << "-----------\n";

if (resultRecorded) {

    std::cout
        << "Match 2 completed successfully.\n";
}
else {

    std::cout
        << "Failed to record Match 2 result.\n";
}

    std::cout << "\nFINAL AFTER RESULT\n";
std::cout << "------------------\n";

for (const Round& round : rounds) {

    if (round.getRoundName() == "Final") {

        for (
            const Match& match :
            round.getMatches()
        ) {

            std::cout
                << "Match "
                << match.getMatchId()
                << ": ";

            if (
                match.getParticipant1Id()
                == -1
            ) {

                std::cout << "BYE";
            }
            else {

                std::cout
                    << "Participant "
                    << match.getParticipant1Id();
            }

            std::cout << " vs ";

            if (
                match.getParticipant2Id()
                == -1
            ) {

                std::cout << "BYE";
            }
            else {

                std::cout
                    << "Participant "
                    << match.getParticipant2Id();
            }

            std::cout << "\n";
        }
    }
}

    std::cout << "\nGENERATED KNOCKOUT BRACKET\n";
std::cout << "==========================\n";

for (const Round& round : rounds) {

    std::cout << "\n"
              << round.getRoundName()
              << "\n";

    std::cout << "--------------------------\n";

    for (const Match& match : round.getMatches()) {

        std::cout
            << "Match "
            << match.getMatchId()
            << ": ";

        if (match.getParticipant1Id() == -1) {
            std::cout << "BYE";
        }
        else {
            std::cout
                << "Participant "
                << match.getParticipant1Id();
        }

        std::cout << " vs ";

        if (match.getParticipant2Id() == -1) {
            std::cout << "BYE";
        }
        else {
            std::cout
                << "Participant "
                << match.getParticipant2Id();
        }

        if (match.getSourceMatch1Id() != -1) {

            std::cout
                << " [Sources: "
                << match.getSourceMatch1Id()
                << ", "
                << match.getSourceMatch2Id()
                << "]";
        }

        if (match.getStatus() ==
            MatchStatus::COMPLETED) {

            std::cout
                << " -> Winner: "
                << match.getWinnerId();
        }

        std::cout << "\n";
    }
}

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