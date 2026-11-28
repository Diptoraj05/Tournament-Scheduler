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
        TieBreakMethod::POINT_DIFFERENCE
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
            else if (round.getRoundNumber() == 1) {

                std::cout << "BYE";
            }
            else {

                std::cout << "TBD";
            }


            std::cout << " vs ";


            if (match.getParticipant2Id() != -1) {

                std::cout << "Participant "
                          << match.getParticipant2Id();
            }
            else if (round.getRoundNumber() == 1) {

                std::cout << "BYE";
            }
            else {

                std::cout << "TBD";
            }


            std::cout << "\n";
        }
    }


    // ---------------------------------------
    // 4. Create actual badminton matches for semifinals
    // ---------------------------------------

    // Inspect actual participants from generated Round 1 fixtures
    const Match& semi1 = rounds[0].getMatches()[0];
    const Match& semi2 = rounds[0].getMatches()[1];

    int semi1_p1 = semi1.getParticipant1Id();
    int semi1_p2 = semi1.getParticipant2Id();

    int semi2_p1 = semi2.getParticipant1Id();
    int semi2_p2 = semi2.getParticipant2Id();

    BadmintonMatch badmintonMatch1(semi1_p1, semi1_p2);
    badmintonMatch1.addGameResult(21, 18);
    badmintonMatch1.addGameResult(19, 21);
    badmintonMatch1.addGameResult(21, 16);

    int winner1 = badmintonMatch1.getMatchWinner();

    std::cout << "\nBADMINTON MATCH RESULT (Semifinal 1)\n";
    std::cout << "====================================\n";
    std::cout << "Player " << semi1_p1 << " vs Player " << semi1_p2 << "\n";
    std::cout << "Game 1: 21-18\n";
    std::cout << "Game 2: 19-21\n";
    std::cout << "Game 3: 21-16\n";
    std::cout << "Winner: Participant " << winner1 << "\n";

    BadmintonMatch badmintonMatch2(semi2_p1, semi2_p2);
    badmintonMatch2.addGameResult(17, 21);
    badmintonMatch2.addGameResult(21, 19);
    badmintonMatch2.addGameResult(18, 21);

    int winner2 = badmintonMatch2.getMatchWinner();

    std::cout << "\nBADMINTON MATCH RESULT (Semifinal 2)\n";
    std::cout << "====================================\n";
    std::cout << "Player " << semi2_p1 << " vs Player " << semi2_p2 << "\n";
    std::cout << "Game 1: 17-21\n";
    std::cout << "Game 2: 21-19\n";
    std::cout << "Game 3: 18-21\n";
    std::cout << "Winner: Participant " << winner2 << "\n";

    // ---------------------------------------
    // 5. Connect badminton results to tournament engine
    // ---------------------------------------

    std::cout << "\nTOURNAMENT RESULT UPDATE\n";
    std::cout << "=======================\n";

    bool resultRecorded1 = engine.recordResult(rounds, semi1.getMatchId(), winner1);
    if (resultRecorded1) {
        std::cout << "Semifinal 1 result recorded successfully.\n";
        std::cout << "Winner propagated to next round.\n";
    }
    else {
        std::cout << "Failed to record Semifinal 1 result.\n";
    }

    bool resultRecorded2 = engine.recordResult(rounds, semi2.getMatchId(), winner2);
    if (resultRecorded2) {
        std::cout << "Semifinal 2 result recorded successfully.\n";
        std::cout << "Winner propagated to next round.\n";
    }
    else {
        std::cout << "Failed to record Semifinal 2 result.\n";
    }


    // ---------------------------------------
    // 6. Display updated tournament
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
            else if (round.getRoundNumber() == 1) {

                std::cout << "BYE";
            }
            else {

                std::cout << "TBD";
            }


            std::cout << " vs ";


            if (match.getParticipant2Id() != -1) {

                std::cout << "Participant "
                          << match.getParticipant2Id();
            }
            else if (round.getRoundNumber() == 1) {

                std::cout << "BYE";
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
        TieBreakMethod::POINT_DIFFERENCE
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
    // 13. Record Round Robin results (Partial Tournament: 3 of 6 matches completed)
    // =======================================

    std::cout << "\n\nRECORDING ROUND ROBIN RESULTS (Partial Tournament: 3 of 6 Matches)\n";
    std::cout << "===================================================================\n";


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
    // 107 wins 2-1
    // Points: 40-45

    

bool rrResult3 =
    engine.recordRoundRobinResult(
        roundRobinTournament,
        3,
        1,
        2,
        40,
        45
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

    std::cout << "\n\nUPDATED ROUND ROBIN STANDINGS (Partial - 3 Matches Completed)\n";
    std::cout << "===============================================================\n";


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

// ============================================================
// GROUP STAGE TEST
// ============================================================

TournamentRules groupRules(
    TournamentFormat::GROUP_KNOCKOUT,
    MatchFormat::BEST_OF_3,
    21,
    2,
    30,
    SeedingMethod::RANKING,
    ByePolicy::HIGHEST_SEEDS,
    30,
    30,
    TieBreakMethod::POINT_DIFFERENCE,
    2,   // number of groups
    2    // qualifiers per group
);


Tournament groupTournament(
    3,
    "Group Stage Test",
    "Badminton",
    "Men Singles",
    groupRules
);


// Create 8 players

Player p201(201, "Player 201", 1, 1000);
Player p202(202, "Player 202", 2, 900);
Player p203(203, "Player 203", 3, 800);
Player p204(204, "Player 204", 4, 700);

Player p205(205, "Player 205", 5, 600);
Player p206(206, "Player 206", 6, 500);
Player p207(207, "Player 207", 7, 400);
Player p208(208, "Player 208", 8, 300);


// Add participants

groupTournament.addParticipant(&p201);
groupTournament.addParticipant(&p202);
groupTournament.addParticipant(&p203);
groupTournament.addParticipant(&p204);

groupTournament.addParticipant(&p205);
groupTournament.addParticipant(&p206);
groupTournament.addParticipant(&p207);
groupTournament.addParticipant(&p208);


// Generate full group stage (groups + round-robin fixtures + standings)
bool groupStageOk = engine.generateGroupStage(groupTournament);

std::cout << "\n\nGROUP STAGE + KNOCKOUT TEST\n";
std::cout << "===========================\n";

if (!groupStageOk) {
    std::cout << "Failed to generate group stage.\n";
    return 1;
}

for (const Group& group : groupTournament.getGroups()) {
    std::cout << "\n" << group.getGroupName() << "\n";
    std::cout << "----------------\n";
    for (Participant* participant : group.getParticipants()) {
        if (participant != nullptr) {
            std::cout << "Participant " << participant->getId() << "\n";
        }
    }
    for (const Round& round : group.getRounds()) {
        std::cout << "  " << round.getRoundName() << ":\n";
        for (const Match& match : round.getMatches()) {
            std::cout << "    Match " << match.getMatchId() << ": "
                      << "Participant " << match.getParticipant1Id()
                      << " vs Participant " << match.getParticipant2Id() << "\n";
        }
    }
}

// Simulate all group stage matches (higher-seeded / lower-ID participant wins 2-0)
for (const Group& group : groupTournament.getGroups()) {
    for (const Round& round : group.getRounds()) {
        for (const Match& match : round.getMatches()) {
            if (match.getStatus() != MatchStatus::COMPLETED &&
                match.getParticipant1Id() != -1 &&
                match.getParticipant2Id() != -1) {
                bool p1Wins = (match.getParticipant1Id() < match.getParticipant2Id());
                engine.recordGroupMatchResult(
                    groupTournament,
                    match.getMatchId(),
                    p1Wins ? 2 : 0,
                    p1Wins ? 0 : 2,
                    p1Wins ? 42 : 28,
                    p1Wins ? 28 : 42
                );
            }
        }
    }
}

std::cout << "\nGROUP STAGE STANDINGS\n";
std::cout << "=====================\n";
for (const Group& group : groupTournament.getGroups()) {
    std::cout << "\n" << group.getGroupName() << ":\n";
    for (const Standing& s : group.getStandings()) {
        std::cout << "  Participant " << s.getParticipantId()
                  << " | P=" << s.getMatchesPlayed()
                  << " W=" << s.getWins()
                  << " L=" << s.getLosses()
                  << " Pts=" << s.getPoints()
                  << " PD=" << s.getPointDifference() << "\n";
    }
}

if (engine.isGroupStageComplete(groupTournament) &&
    engine.generateKnockoutStage(groupTournament)) {
    std::cout << "\nKNOCKOUT STAGE GENERATED\n";
    std::cout << "========================\n";

    // Play through knockout rounds
    for (std::size_t rIdx = 0; rIdx < groupTournament.getRounds().size(); ++rIdx) {
        const Round& koRound = groupTournament.getRounds()[rIdx];
        std::cout << "\n" << koRound.getRoundName() << "\n";
        for (std::size_t mIdx = 0; mIdx < koRound.getMatches().size(); ++mIdx) {
            const Match& m = groupTournament.getRounds()[rIdx].getMatches()[mIdx];
            std::cout << "  Match " << m.getMatchId() << ": Participant "
                      << m.getParticipant1Id() << " vs Participant "
                      << m.getParticipant2Id() << "\n";
            if (m.getStatus() != MatchStatus::COMPLETED &&
                m.getParticipant1Id() != -1 &&
                m.getParticipant2Id() != -1) {
                engine.recordResult(
                    groupTournament,
                    m.getMatchId(),
                    m.getParticipant1Id()
                );
            }
        }
    }

    int championId = engine.getTournamentWinnerId(groupTournament);
    std::cout << "\nGroup+Knockout Champion: Participant " << championId << "\n";
}

    return 0;
}