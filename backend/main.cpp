#include <iostream>

#include "models/Player.h"
#include "models/Tournament.h"
#include "models/TournamentRules.h"
#include "engine/TournamentEngine.h"
#include "sports/BadmintonMatch.h"


int main() {

    // ---------------------------------------
    // 1. Create tournament
    // ---------------------------------------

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


    // ---------------------------------------
    // 2. Create players
    // ---------------------------------------

    Player player1(101, "Rahul", 1, 1000);
    Player player2(102, "Amit", 2, 900);
    Player player3(103, "Rohan", 3, 800);
    Player player4(104, "Arjun", 4, 700);


    tournament.addParticipant(&player1);
    tournament.addParticipant(&player2);
    tournament.addParticipant(&player3);
    tournament.addParticipant(&player4);


    // ---------------------------------------
    // 3. Generate knockout bracket
    // ---------------------------------------

    TournamentEngine engine;


    std::vector<Round> rounds =
        engine.generateFixtures(tournament);


    std::cout << "\nGENERATED TOURNAMENT\n";
    std::cout << "====================\n";


    for (const Round& round : rounds) {

        std::cout << "\n"
                  << round.getRoundName()
                  << "\n";

        std::cout << "--------------------\n";


        for (const Match& match : round.getMatches()) {

            std::cout << "Match "
                      << match.getMatchNumber()
                      << ": ";


            if (match.getParticipant1Id() != -1) {

                std::cout << "Participant "
                          << match.getParticipant1Id();
            }
            else {

                std::cout << "BYE";
            }


            std::cout << " vs ";


            if (match.getParticipant2Id() != -1) {

                std::cout << "Participant "
                          << match.getParticipant2Id();
            }
            else {

                std::cout << "BYE";
            }


            std::cout << "\n";
        }
    }


    // ---------------------------------------
    // 4. Create actual badminton match
    // ---------------------------------------

    BadmintonMatch badmintonMatch(101, 102);


    badmintonMatch.addGameResult(21, 18);
    badmintonMatch.addGameResult(19, 21);
    badmintonMatch.addGameResult(21, 16);


    // ---------------------------------------
    // 5. Get badminton match winner
    // ---------------------------------------

    int winnerId =
        badmintonMatch.getMatchWinner();


    std::cout << "\nBADMINTON MATCH RESULT\n";
    std::cout << "======================\n";


    std::cout << "Player 101 vs Player 102\n";
    std::cout << "Game 1: 21-18\n";
    std::cout << "Game 2: 19-21\n";
    std::cout << "Game 3: 21-16\n";


    std::cout << "Winner: Participant "
              << winnerId
              << "\n";


    // ---------------------------------------
    // 6. Connect badminton result
    //    to tournament engine
    // ---------------------------------------

    bool resultRecorded =
        engine.recordResult(
            rounds,
            1,
            winnerId
        );


    bool secondResult =
        engine.recordResult(
            rounds,
            2,
            103
        );


    if (secondResult) {

        std::cout
            << "Second semifinal completed successfully.\n";
    }


    std::cout << "\nTOURNAMENT RESULT UPDATE\n";
    std::cout << "=======================\n";


    if (resultRecorded) {

        std::cout
            << "Match result recorded successfully.\n";

        std::cout
            << "Winner propagated to next round.\n";
    }
    else {

        std::cout
            << "Failed to record match result.\n";
    }


    // ---------------------------------------
    // 7. Display updated tournament
    // ---------------------------------------

    std::cout << "\nUPDATED TOURNAMENT\n";
    std::cout << "==================\n";


    for (const Round& round : rounds) {

        std::cout << "\n"
                  << round.getRoundName()
                  << "\n";

        std::cout << "--------------------\n";


        for (const Match& match : round.getMatches()) {

            std::cout << "Match "
                      << match.getMatchNumber()
                      << ": ";


            if (match.getParticipant1Id() != -1) {

                std::cout << "Participant "
                          << match.getParticipant1Id();
            }
            else {

                std::cout << "TBD";
            }


            std::cout << " vs ";


            if (match.getParticipant2Id() != -1) {

                std::cout << "Participant "
                          << match.getParticipant2Id();
            }
            else {

                std::cout << "TBD";
            }


            std::cout << "\n";
        }
    }


    // =======================================
    // 8. ROUND ROBIN TEST
    // =======================================

    TournamentRules roundRobinRules(
        TournamentFormat::ROUND_ROBIN,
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


    Tournament roundRobinTournament(
        2,
        "IEM Badminton Round Robin",
        "Badminton",
        "Men's Singles",
        roundRobinRules
    );


    Player player5(
        105,
        "Player 5",
        5,
        600
    );

    Player player6(
        106,
        "Player 6",
        6,
        500
    );

    Player player7(
        107,
        "Player 7",
        7,
        400
    );

    Player player8(
        108,
        "Player 8",
        8,
        300
    );


    roundRobinTournament.addParticipant(&player5);
    roundRobinTournament.addParticipant(&player6);
    roundRobinTournament.addParticipant(&player7);
    roundRobinTournament.addParticipant(&player8);


    // ---------------------------------------
    // 9. Generate Round Robin fixtures
    // ---------------------------------------

    std::vector<Round> roundRobinRounds =
        engine.generateFixtures(
            roundRobinTournament
        );


    // Store generated rounds inside tournament

    roundRobinTournament.getRounds() =
        roundRobinRounds;


    // Initialize standings

    engine.initializeStandings(
        roundRobinTournament
    );


    // ---------------------------------------
    // 10. Display Round Robin fixtures
    // ---------------------------------------

    std::cout << "\n\nROUND ROBIN TEST\n";
    std::cout << "================\n";


    for (const Round& round : roundRobinRounds) {

        std::cout << "\n"
                  << round.getRoundName()
                  << "\n";

        std::cout << "----------------\n";


        for (const Match& match : round.getMatches()) {

            std::cout << "Match "
                      << match.getMatchNumber()
                      << ": ";


            if (match.getParticipant1Id() != -1) {

                std::cout << "Participant "
                          << match.getParticipant1Id();
            }
            else {

                std::cout << "BYE";
            }


            std::cout << " vs ";


            if (match.getParticipant2Id() != -1) {

                std::cout << "Participant "
                          << match.getParticipant2Id();
            }
            else {

                std::cout << "BYE";
            }


            std::cout << "\n";
        }
    }


    // ---------------------------------------
    // 11. Count total matches
    // ---------------------------------------

    int totalMatches = 0;


    for (const Round& round : roundRobinRounds) {

        totalMatches +=
            static_cast<int>(
                round.getMatches().size()
            );
    }


    std::cout << "\nTotal matches generated: "
              << totalMatches
              << "\n";


    // ---------------------------------------
    // 12. Display initial standings
    // ---------------------------------------

    std::cout << "\n\nINITIAL ROUND ROBIN STANDINGS\n";
    std::cout << "=============================\n";


    std::cout
        << "Participant"
        << "\tPlayed"
        << "\tWins"
        << "\tLosses"
        << "\tPoints"
        << "\n";


    std::cout
        << "------------------------------------------------\n";


    for (
        const Standing& standing :
        roundRobinTournament.getStandings()
    ) {

        std::cout
            << standing.getParticipantId()
            << "\t\t"
            << standing.getMatchesPlayed()
            << "\t"
            << standing.getWins()
            << "\t"
            << standing.getLosses()
            << "\t"
            << standing.getPoints()
            << "\n";
    }


    // =======================================
    // 13. Record Round Robin results
    // =======================================

    std::cout << "\n\nRECORDING ROUND ROBIN RESULTS\n";
    std::cout << "=============================\n";


    // Match 1:
    // 105 vs 108
    // 105 wins 2-1
    // Points: 42-38

    bool rrResultRecorded =
        engine.recordRoundRobinResult(
            roundRobinTournament,
            1,
            2,
            1,
            42,
            38
        );


    if (rrResultRecorded) {

        std::cout
            << "Match 1 result recorded successfully.\n";
    }
    else {

        std::cout
            << "Failed to record Match 1 result.\n";
    }


    // Match 2:
    // 106 vs 107
    // 106 wins 2-0
    // Points: 42-30

    bool rrResult2 =
        engine.recordRoundRobinResult(
            roundRobinTournament,
            2,
            2,
            0,
            42,
            30
        );


    if (rrResult2) {

        std::cout
            << "Match 2 result recorded successfully.\n";
    }
    else {

        std::cout
            << "Failed to record Match 2 result.\n";
    }


    // Match 3:
    // 105 vs 107
    // 105 wins 2-1
    // Points: 45-40

    bool rrResult3 =
        engine.recordRoundRobinResult(
            roundRobinTournament,
            3,
            2,
            1,
            45,
            40
        );


    if (rrResult3) {

        std::cout
            << "Match 3 result recorded successfully.\n";
    }
    else {

        std::cout
            << "Failed to record Match 3 result.\n";
    }


    // ---------------------------------------
    // 14. Sort standings
    // ---------------------------------------

    engine.sortStandings(
        roundRobinTournament
    );


    // ---------------------------------------
    // 15. Display final standings
    // ---------------------------------------

    std::cout << "\n\nUPDATED ROUND ROBIN STANDINGS\n";
    std::cout << "=============================\n";


    std::cout
        << "Participant"
        << "\tPlayed"
        << "\tWins"
        << "\tLosses"
        << "\tPoints"
        << "\tGames"
        << "\tGameDiff"
        << "\tPointDiff"
        << "\n";


    std::cout
        << "--------------------------------------------------------------------------\n";


    for (
        const Standing& standing :
        roundRobinTournament.getStandings()
    ) {

        std::cout
            << standing.getParticipantId()
            << "\t\t"
            << standing.getMatchesPlayed()
            << "\t"
            << standing.getWins()
            << "\t"
            << standing.getLosses()
            << "\t"
            << standing.getPoints()
            << "\t"
            << standing.getGamesWon()
            << "-"
            << standing.getGamesLost()
            << "\t"
            << standing.getGameDifference()
            << "\t"
            << standing.getPointDifference()
            << "\n";
    }


    return 0;
}