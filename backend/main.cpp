#include <iostream>

#include "include/models/Round.h"


int main() {

    // Create a quarterfinal round
    Round quarterFinals(
        1,
        100,
        1,
        "Quarterfinal"
    );


    // Create two matches
    Match match1(1, 1, 1);
    Match match2(2, 1, 2);


    // Add matches to the round
    quarterFinals.addMatch(match1);
    quarterFinals.addMatch(match2);


    // Find Match 2
    Match* foundMatch = quarterFinals.findMatchById(2);


    if (foundMatch != nullptr) {

        foundMatch->setParticipant1Id(101);
        foundMatch->setParticipant2Id(102);

        foundMatch->setWinnerId(101);

        foundMatch->setStatus(
            MatchStatus::COMPLETED
        );
    }


    // Display round information
    std::cout << "ROUND INFORMATION\n";

    std::cout << "Round ID: "
              << quarterFinals.getRoundId()
              << "\n";

    std::cout << "Tournament ID: "
              << quarterFinals.getTournamentId()
              << "\n";

    std::cout << "Round Number: "
              << quarterFinals.getRoundNumber()
              << "\n";

    std::cout << "Round Name: "
              << quarterFinals.getRoundName()
              << "\n";

    std::cout << "Number of Matches: "
              << quarterFinals.getMatches().size()
              << "\n";


    // Display updated Match 2
    if (foundMatch != nullptr) {

        std::cout << "\nMATCH 2\n";

        std::cout << "Participant 1: "
                  << foundMatch->getParticipant1Id()
                  << "\n";

        std::cout << "Participant 2: "
                  << foundMatch->getParticipant2Id()
                  << "\n";

        std::cout << "Winner: "
                  << foundMatch->getWinnerId()
                  << "\n";
    }


    return 0;
}