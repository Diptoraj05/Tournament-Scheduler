#include <iostream>

#include "include/models/Match.h"

int main() {

    // -----------------------------
    // Create Quarterfinals
    // -----------------------------

    Match quarterFinal1(1, 1, 1);
    Match quarterFinal2(2, 1, 2);

    quarterFinal1.setParticipant1Id(101);
    quarterFinal1.setParticipant2Id(102);

    quarterFinal2.setParticipant1Id(103);
    quarterFinal2.setParticipant2Id(104);


    // -----------------------------
    // Create Semifinal
    // -----------------------------

    Match semiFinal1(3, 2, 1);

    // Semifinal depends on QF1 and QF2
    semiFinal1.setSourceMatch1Id(
        quarterFinal1.getMatchId()
    );

    semiFinal1.setSourceMatch2Id(
        quarterFinal2.getMatchId()
    );


    // -----------------------------
    // QF results
    // -----------------------------

    quarterFinal1.setWinnerId(101);
    quarterFinal1.setStatus(MatchStatus::COMPLETED);

    quarterFinal2.setWinnerId(104);
    quarterFinal2.setStatus(MatchStatus::COMPLETED);


    // -----------------------------
    // Progress winners to semifinal
    // -----------------------------

    semiFinal1.setParticipant1Id(
        quarterFinal1.getWinnerId()
    );

    semiFinal1.setParticipant2Id(
        quarterFinal2.getWinnerId()
    );


    // -----------------------------
    // Display result
    // -----------------------------

    std::cout << "TOURNAMENT PROGRESSION\n\n";

    std::cout << "Quarterfinal 1\n";
    std::cout << "101 vs 102\n";
    std::cout << "Winner: "
              << quarterFinal1.getWinnerId() << "\n\n";

    std::cout << "Quarterfinal 2\n";
    std::cout << "103 vs 104\n";
    std::cout << "Winner: "
              << quarterFinal2.getWinnerId() << "\n\n";

    std::cout << "Semifinal 1\n";
    std::cout << "Participant 1: "
              << semiFinal1.getParticipant1Id() << "\n";

    std::cout << "Participant 2: "
              << semiFinal1.getParticipant2Id() << "\n";

    return 0;
}