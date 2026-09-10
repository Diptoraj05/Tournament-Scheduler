#include "../include/engine/TournamentEngine.h"

#include <algorithm>
#include <iostream>


// ============================================================
// GENERATE FIXTURES
// ============================================================

std::vector<Round> TournamentEngine::generateFixtures(
    const Tournament& tournament
) {

    switch (tournament.getRules().getFormat()) {

        case TournamentFormat::SINGLE_ELIMINATION:

            return generateKnockout(tournament);


        case TournamentFormat::ROUND_ROBIN:

            return generateRoundRobin(tournament);


        default:

            return {};
    }
}


// ============================================================
// GENERATE KNOCKOUT TOURNAMENT
// ============================================================

std::vector<Round> TournamentEngine::generateKnockout(
    const Tournament& tournament
) {

    std::vector<Round> rounds;


    // --------------------------------------------------------
    // STEP 1: Count participants
    // --------------------------------------------------------

    int participantCount =
        static_cast<int>(
            tournament.getParticipants().size()
        );


    // A knockout tournament needs at least 2 participants

    if (participantCount < 2) {

        return rounds;
    }


    // --------------------------------------------------------
    // STEP 2: Calculate bracket size
    // --------------------------------------------------------

    int bracketSize =
        nextPowerOfTwo(participantCount);


    // --------------------------------------------------------
    // STEP 3: Seed participants
    // --------------------------------------------------------

    std::vector<Participant*> seededParticipants =
        seedParticipants(tournament);


    // --------------------------------------------------------
    // STEP 4: Generate seed positions
    // --------------------------------------------------------

    std::vector<int> seedPositions =
        generateSeedPositions(bracketSize);


    // --------------------------------------------------------
    // STEP 5: Create bracket slots
    // --------------------------------------------------------

    std::vector<Participant*> bracketSlots(
        bracketSize,
        nullptr
    );


    for (int i = 0; i < bracketSize; i++) {

        int seed =
            seedPositions[i];


        if (seed <= participantCount) {

            bracketSlots[i] =
                seededParticipants[seed - 1];
        }
    }


    // --------------------------------------------------------
    // STEP 6: Calculate number of rounds
    // --------------------------------------------------------

    int numberOfRounds = 0;

    int temp = bracketSize;


    while (temp > 1) {

        temp /= 2;

        numberOfRounds++;
    }


    // --------------------------------------------------------
    // STEP 7: Create Round 1
    // --------------------------------------------------------

    Round firstRound(
        1,
        tournament.getTournamentId(),
        1,
        "Round 1"
    );


    int nextMatchId = 1;


    // --------------------------------------------------------
    // STEP 8: Create Round 1 matches
    // --------------------------------------------------------

    for (
        int i = 0;
        i < bracketSize;
        i += 2
    ) {

        Match match(
            nextMatchId,
            firstRound.getRoundId(),
            (i / 2) + 1
        );


        Participant* p1 =
            bracketSlots[i];


        Participant* p2 =
            bracketSlots[i + 1];


        // ----------------------------------------------------
        // Assign participant 1
        // ----------------------------------------------------

        if (p1 != nullptr) {

            match.setParticipant1Id(
                p1->getId()
            );
        }


        // ----------------------------------------------------
        // Assign participant 2
        // ----------------------------------------------------

        if (p2 != nullptr) {

            match.setParticipant2Id(
                p2->getId()
            );
        }


        // ----------------------------------------------------
        // Handle BYE
        // ----------------------------------------------------

        if (
            p1 != nullptr &&
            p2 == nullptr
        ) {

            match.setWinnerId(
                p1->getId()
            );

            match.setStatus(
                MatchStatus::COMPLETED
            );
        }


        else if (
            p1 == nullptr &&
            p2 != nullptr
        ) {

            match.setWinnerId(
                p2->getId()
            );

            match.setStatus(
                MatchStatus::COMPLETED
            );
        }


        firstRound.addMatch(match);


        nextMatchId++;
    }


    // Add Round 1 to tournament

    rounds.push_back(firstRound);


    // --------------------------------------------------------
    // STEP 9: Create remaining rounds
    // --------------------------------------------------------

    int matchesInPreviousRound =
        bracketSize / 2;


    for (
        int roundNumber = 2;
        roundNumber <= numberOfRounds;
        roundNumber++
    ) {


        // ----------------------------------------------------
        // Give the final a special name
        // ----------------------------------------------------

        std::string roundName;


        if (
            roundNumber ==
            numberOfRounds
        ) {

            roundName = "Final";
        }

        else {

            roundName =
                "Round " +
                std::to_string(roundNumber);
        }


        Round round(
            roundNumber,
            tournament.getTournamentId(),
            roundNumber,
            roundName
        );


        // ----------------------------------------------------
        // Number of matches in this round
        // ----------------------------------------------------

        int matchesInCurrentRound =
            matchesInPreviousRound / 2;


        // ----------------------------------------------------
        // Create matches
        // ----------------------------------------------------

        for (
            int i = 0;
            i < matchesInCurrentRound;
            i++
        ) {

            Match match(
                nextMatchId,
                round.getRoundId(),
                i + 1
            );


            // Find first match ID
            // from previous round

            int firstMatchOfPreviousRound =
                nextMatchId -
                matchesInPreviousRound;


            // ------------------------------------------------
            // Source Match 1
            // ------------------------------------------------

            int sourceMatch1 =
                firstMatchOfPreviousRound +
                (i * 2);


            // ------------------------------------------------
            // Source Match 2
            // ------------------------------------------------

            int sourceMatch2 =
                firstMatchOfPreviousRound +
                (i * 2) +
                1;


            match.setSourceMatch1Id(
                sourceMatch1
            );


            match.setSourceMatch2Id(
                sourceMatch2
            );


            round.addMatch(match);


            nextMatchId++;
        }


        // Add round

        rounds.push_back(round);


        matchesInPreviousRound =
            matchesInCurrentRound;
    }


    // --------------------------------------------------------
    // STEP 10: Propagate BYE winners
    // --------------------------------------------------------

    for (Round& round : rounds) {

        for (
            const Match& match :
            round.getMatches()
        ) {

            if (
                match.getStatus() ==
                MatchStatus::COMPLETED
            ) {

                propagateWinner(
                    rounds,
                    match.getMatchId(),
                    match.getWinnerId()
                );
            }
        }
    }


    return rounds;
}


// ============================================================
// GENERATE ROUND ROBIN
// ============================================================

std::vector<Round> TournamentEngine::generateRoundRobin(
    const Tournament& tournament
) {

    // Round robin will be implemented later

    return {};
}


// ============================================================
// NEXT POWER OF TWO
// ============================================================

int TournamentEngine::nextPowerOfTwo(
    int n
) const {

    int power = 1;


    while (power < n) {

        power *= 2;
    }


    return power;
}


// ============================================================
// SEED PARTICIPANTS
// ============================================================

std::vector<Participant*> TournamentEngine::seedParticipants(
    const Tournament& tournament
) const {

    std::vector<Participant*> seeded =
        tournament.getParticipants();


    // Sort according to ranking

    std::sort(
        seeded.begin(),
        seeded.end(),
        [](
            Participant* a,
            Participant* b
        ) {

            return
                a->getRankingValue()
                <
                b->getRankingValue();
        }
    );


    return seeded;
}


// ============================================================
// GENERATE SEED POSITIONS
// ============================================================

std::vector<int> TournamentEngine::generateSeedPositions(
    int bracketSize
) const {

    std::vector<int> positions = {
        1,
        2
    };


    int currentSize = 2;


    while (
        currentSize <
        bracketSize
    ) {

        int nextSize =
            currentSize * 2;


        std::vector<int> newPositions;


        for (int seed : positions) {

            newPositions.push_back(
                seed
            );


            newPositions.push_back(
                nextSize + 1 - seed
            );
        }


        positions =
            newPositions;


        currentSize =
            nextSize;
    }


    return positions;
}


// ============================================================
// PROPAGATE WINNER
// ============================================================

void TournamentEngine::propagateWinner(
    std::vector<Round>& rounds,
    int completedMatchId,
    int winnerId
) const {

    for (Round& round : rounds) {

        for (
            Match& match :
            round.getMatches()
        ) {

            // Winner enters participant 1

            if (
                match.getSourceMatch1Id() ==
                completedMatchId
            ) {

                match.setParticipant1Id(
                    winnerId
                );
            }


            // Winner enters participant 2

            if (
                match.getSourceMatch2Id() ==
                completedMatchId
            ) {

                match.setParticipant2Id(
                    winnerId
                );
            }
        }
    }
}
bool TournamentEngine::recordResult(
    std::vector<Round>& rounds,
    int matchId,
    int winnerId
){

    // Search for the match
    for (Round& round : rounds) {

        Match* match =
            round.findMatchById(matchId);

        if (match == nullptr) {
            continue;
        }

        // Match must have two participants
        if (
            match->getParticipant1Id() == -1 ||
            match->getParticipant2Id() == -1
        ) {

            return false;
        }

        // Match must not already be completed
        if (
            match->getStatus() ==
            MatchStatus::COMPLETED
        ) {

            return false;
        }

        // Winner must be one of the participants
        if (
            winnerId !=
                match->getParticipant1Id() &&
            winnerId !=
                match->getParticipant2Id()
        ) {

            return false;
        }

        // Set winner
        match->setWinnerId(winnerId);

        // Mark match completed
        match->setStatus(
            MatchStatus::COMPLETED
        );

        // Move winner to next round
        propagateWinner(
            rounds,
            matchId,
            winnerId
        );

        return true;
    }

    // Match was not found
    return false;
}