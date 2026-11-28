#include "../include/engine/TournamentEngine.h"
#include "../include/integration/PythonEngineBridge.h"

#include <algorithm>
#include <cctype>
#include <iostream>
#include <map>
#include <unordered_set>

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

        case TournamentFormat::DOUBLE_ELIMINATION:
        case TournamentFormat::SWISS: {
            if (bridge_) {
                auto res = bridge_->generateFixtures(const_cast<Tournament&>(tournament));
                if (res.success && res.data.has_value()) {
                    return res.data.value();
                }
            } else {
                PythonEngineBridge defaultBridge;
                auto res = defaultBridge.generateFixtures(const_cast<Tournament&>(tournament));
                if (res.success && res.data.has_value()) {
                    return res.data.value();
                }
            }
            return {};
        }

        case TournamentFormat::GROUP_KNOCKOUT: {
            std::vector<Group> groups = generateGroups(tournament);
            if (groups.empty()) {
                return {};
            }
            std::vector<Round> allRounds;
            int nextRoundId = 1;
            int nextMatchId = 1;
            for (const Group& group : groups) {
                std::vector<Round> groupRounds = generateRoundRobinRounds(
                    group.getParticipants(),
                    tournament.getTournamentId(),
                    nextRoundId,
                    nextMatchId,
                    group.getGroupName() + " - Round "
                );
                for (const Round& r : groupRounds) {
                    nextRoundId++;
                    nextMatchId += static_cast<int>(r.getMatches().size());
                    allRounds.push_back(r);
                }
            }
            return allRounds;
        }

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
    return generateKnockoutFromSeededParticipants(
        seedParticipants(tournament),
        tournament.getTournamentId(),
        1,
        1,
        ""
    );
}

std::vector<Round> TournamentEngine::generateKnockoutFromSeededParticipants(
    const std::vector<Participant*>& seededParticipants,
    int tournamentId,
    int startingRoundId,
    int startingMatchId,
    const std::string& roundNamePrefix
) const {

    std::vector<Round> rounds;

    int participantCount = static_cast<int>(seededParticipants.size());
    if (participantCount < 2) {
        return rounds;
    }

    int bracketSize = nextPowerOfTwo(participantCount);
    std::vector<int> seedPositions = generateSeedPositions(bracketSize);

    std::vector<Participant*> bracketSlots(bracketSize, nullptr);
    for (int i = 0; i < bracketSize; i++) {
        int seed = seedPositions[i];
        if (seed <= participantCount) {
            bracketSlots[i] = seededParticipants[seed - 1];
        }
    }

    int numberOfRounds = 0;
    int temp = bracketSize;
    while (temp > 1) {
        temp /= 2;
        numberOfRounds++;
    }

    std::string firstRoundName = roundNamePrefix + "Round 1";
    if (!roundNamePrefix.empty() && numberOfRounds == 1) {
        firstRoundName = roundNamePrefix + "Final";
    }

    Round firstRound(
        startingRoundId,
        tournamentId,
        1,
        firstRoundName
    );

    int nextMatchId = startingMatchId;

    for (int i = 0; i < bracketSize; i += 2) {
        Match match(
            nextMatchId,
            firstRound.getRoundId(),
            (i / 2) + 1
        );

        Participant* p1 = bracketSlots[i];
        Participant* p2 = bracketSlots[i + 1];

        if (p1 != nullptr) {
            match.setParticipant1Id(p1->getId());
        }
        if (p2 != nullptr) {
            match.setParticipant2Id(p2->getId());
        }

        if (p1 != nullptr && p2 == nullptr) {
            match.setWinnerId(p1->getId());
            match.setStatus(MatchStatus::COMPLETED);
        } else if (p1 == nullptr && p2 != nullptr) {
            match.setWinnerId(p2->getId());
            match.setStatus(MatchStatus::COMPLETED);
        }

        firstRound.addMatch(match);
        nextMatchId++;
    }

    rounds.push_back(firstRound);

    int matchesInPreviousRound = bracketSize / 2;

    for (int roundNumber = 2; roundNumber <= numberOfRounds; roundNumber++) {
        std::string roundName;
        if (roundNumber == numberOfRounds) {
            roundName = roundNamePrefix + "Final";
        } else {
            roundName = roundNamePrefix + "Round " + std::to_string(roundNumber);
        }

        Round round(
            startingRoundId + roundNumber - 1,
            tournamentId,
            roundNumber,
            roundName
        );

        int matchesInCurrentRound = matchesInPreviousRound / 2;

        for (int i = 0; i < matchesInCurrentRound; i++) {
            Match match(
                nextMatchId,
                round.getRoundId(),
                i + 1
            );

            int firstMatchOfPreviousRound = nextMatchId - matchesInPreviousRound;
            int sourceMatch1 = firstMatchOfPreviousRound + (i * 2);
            int sourceMatch2 = firstMatchOfPreviousRound + (i * 2) + 1;

            match.setSourceMatch1Id(sourceMatch1);
            match.setSourceMatch2Id(sourceMatch2);

            round.addMatch(match);
            nextMatchId++;
        }

        rounds.push_back(round);
        matchesInPreviousRound = matchesInCurrentRound;
    }

    for (Round& round : rounds) {
        for (const Match& match : round.getMatches()) {
            if (match.getStatus() == MatchStatus::COMPLETED) {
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
    return generateRoundRobinRounds(
        tournament.getParticipants(),
        tournament.getTournamentId(),
        1,
        1,
        "Round "
    );
}

std::vector<Round> TournamentEngine::generateRoundRobinRounds(
    const std::vector<Participant*>& inputParticipants,
    int tournamentId,
    int startingRoundId,
    int startingMatchId,
    const std::string& roundNamePrefix
) const {

    std::vector<Round> rounds;
    std::vector<Participant*> participants = inputParticipants;

    int participantCount = static_cast<int>(participants.size());
    if (participantCount < 2) {
        return rounds;
    }

    if (participantCount % 2 != 0) {
        participants.push_back(nullptr);
        participantCount++;
    }

    int numberOfRounds = participantCount - 1;
    int matchesPerRound = participantCount / 2;
    int nextMatchId = startingMatchId;

    for (int roundNumber = 1; roundNumber <= numberOfRounds; roundNumber++) {
        Round round(
            startingRoundId + roundNumber - 1,
            tournamentId,
            roundNumber,
            roundNamePrefix + std::to_string(roundNumber)
        );

        for (int i = 0; i < matchesPerRound; i++) {
            Participant* p1 = participants[i];
            Participant* p2 = participants[participantCount - 1 - i];

            Match match(
                nextMatchId,
                round.getRoundId(),
                i + 1
            );

            if (p1 != nullptr) {
                match.setParticipant1Id(p1->getId());
            }
            if (p2 != nullptr) {
                match.setParticipant2Id(p2->getId());
            }

            if (p1 == nullptr && p2 != nullptr) {
                match.setWinnerId(p2->getId());
                match.setStatus(MatchStatus::COMPLETED);
            } else if (p1 != nullptr && p2 == nullptr) {
                match.setWinnerId(p1->getId());
                match.setStatus(MatchStatus::COMPLETED);
            }

            round.addMatch(match);
            nextMatchId++;
        }

        rounds.push_back(round);

        Participant* last = participants.back();
        for (int i = participantCount - 1; i > 1; i--) {
            participants[i] = participants[i - 1];
        }
        participants[1] = last;
    }

    return rounds;
}

// ============================================================
// GENERATE GROUPS
// ============================================================

std::vector<Group> TournamentEngine::generateGroups(
    const Tournament& tournament
) {

    std::vector<Group> groups;

    int numberOfGroups = tournament.getRules().getNumberOfGroups();
    int qualifiersPerGroup = tournament.getRules().getQualifiersPerGroup();

    if (numberOfGroups <= 0) {
        return groups;
    }

    const std::vector<Participant*>& participants = tournament.getParticipants();
    if (participants.empty() || participants.size() < static_cast<std::size_t>(numberOfGroups)) {
        return groups;
    }

    // Prevent null or duplicate participant assignments
    std::unordered_set<int> seenIds;
    for (Participant* p : participants) {
        if (p == nullptr || !seenIds.insert(p->getId()).second) {
            return groups;
        }
    }

    int minGroupSize = static_cast<int>(participants.size()) / numberOfGroups;
    if (minGroupSize < 2) {
        return groups;
    }

    if (qualifiersPerGroup > 0) {
        if (qualifiersPerGroup > minGroupSize) {
            return groups;
        }
        if (numberOfGroups * qualifiersPerGroup < 2) {
            return groups;
        }
    }

    std::vector<Participant*> seededParticipants = seedParticipants(tournament);
    if (seededParticipants.size() != participants.size()) {
        return groups;
    }

    for (int i = 0; i < numberOfGroups; i++) {
        char groupLetter = static_cast<char>('A' + i);
        std::string groupName = "Group ";
        if (i < 26) {
            groupName += groupLetter;
        } else {
            groupName += std::to_string(i + 1);
        }
        groups.emplace_back(i + 1, groupName);
    }

    int groupIndex = 0;
    int direction = 1;

    for (std::size_t i = 0; i < seededParticipants.size(); i++) {
        groups[groupIndex].addParticipant(seededParticipants[i]);

        if (direction == 1) {
            if (groupIndex == numberOfGroups - 1) {
                direction = -1;
            } else {
                groupIndex++;
            }
        } else {
            if (groupIndex == 0) {
                direction = 1;
            } else {
                groupIndex--;
            }
        }
    }

    return groups;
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

            if (
                match.getSourceMatch1Id() ==
                completedMatchId
            ) {

                match.setParticipant1Id(
                    winnerId
                );
            }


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


// ============================================================
// INITIALIZE STANDINGS
// ============================================================

void TournamentEngine::initializeStandings(
    Tournament& tournament
) {

    // Clear previous standings

    tournament.getStandings().clear();


    // Create one standing for every participant

    for (
        Participant* participant :
        tournament.getParticipants()
    ) {

        if (participant != nullptr) {

            tournament.getStandings().push_back(
                Standing(
                    participant->getId()
                )
            );
        }
    }
}


// ============================================================
// RECORD ROUND ROBIN RESULT
// ============================================================

bool TournamentEngine::recordRoundRobinResult(
    Tournament& tournament,
    int matchId,
    int participant1GamesWon,
    int participant2GamesWon,
    int participant1Points,
    int participant2Points
) {

    // --------------------------------------------------------
    // STEP 1: Make sure standings exist
    // --------------------------------------------------------

    if (
        tournament.getStandings().empty()
    ) {

        initializeStandings(
            tournament
        );
    }


    // --------------------------------------------------------
    // STEP 2: Find the match
    // --------------------------------------------------------

    Match* match = nullptr;


    for (
        Round& round :
        tournament.getRounds()
    ) {

        Match* currentMatch =
            round.findMatchById(matchId);


        if (currentMatch != nullptr) {

            match = currentMatch;

            break;
        }
    }


    // Match not found

    if (match == nullptr) {

        return false;
    }


    // --------------------------------------------------------
    // STEP 3: Validate participants
    // --------------------------------------------------------

    int participant1Id =
        match->getParticipant1Id();


    int participant2Id =
        match->getParticipant2Id();


    if (
        participant1Id == -1 ||
        participant2Id == -1
    ) {

        return false;
    }


    // --------------------------------------------------------
    // STEP 4: Validate result
    // --------------------------------------------------------

    if (
        match->getStatus() ==
        MatchStatus::COMPLETED
    ) {

        return false;
    }


    if (
        participant1GamesWon < 0 ||
        participant2GamesWon < 0 ||
        participant1Points < 0 ||
        participant2Points < 0
    ) {

        return false;
    }


    // A winner must have more games won

    if (
        participant1GamesWon ==
        participant2GamesWon
    ) {

        return false;
    }


    // --------------------------------------------------------
    // STEP 5: Determine winner
    // --------------------------------------------------------

    int winnerId;


    if (
        participant1GamesWon >
        participant2GamesWon
    ) {

        winnerId =
            participant1Id;
    }

    else {

        winnerId =
            participant2Id;
    }


    // --------------------------------------------------------
    // STEP 6: Find both standings
    // --------------------------------------------------------

    Standing* standing1 = nullptr;
    Standing* standing2 = nullptr;


    for (
        Standing& standing :
        tournament.getStandings()
    ) {

        if (
            standing.getParticipantId() ==
            participant1Id
        ) {

            standing1 =
                &standing;
        }


        if (
            standing.getParticipantId() ==
            participant2Id
        ) {

            standing2 =
                &standing;
        }
    }


    // Standings not found

    if (
        standing1 == nullptr ||
        standing2 == nullptr
    ) {

        return false;
    }


    // --------------------------------------------------------
    // STEP 7: Update match
    // --------------------------------------------------------

    match->setWinnerId(
        winnerId
    );


    match->setStatus(
        MatchStatus::COMPLETED
    );


    // --------------------------------------------------------
    // STEP 8: Update match statistics
    // --------------------------------------------------------

    standing1->addGames(
        participant1GamesWon,
        participant2GamesWon
    );


    standing2->addGames(
        participant2GamesWon,
        participant1GamesWon
    );


    standing1->addPoints(
        participant1Points,
        participant2Points
    );


    standing2->addPoints(
        participant2Points,
        participant1Points
    );


    // --------------------------------------------------------
    // STEP 9: Update wins and losses
    // --------------------------------------------------------

    if (
        winnerId ==
        participant1Id
    ) {

        standing1->recordWin();

        standing2->recordLoss();
    }

    else {

        standing2->recordWin();

        standing1->recordLoss();
    }

    // --------------------------------------------------------
// STEP 10: Record head-to-head result
// --------------------------------------------------------

if (
    winnerId ==
    participant1Id
) {

    standing1->recordHeadToHeadWin(
        participant2Id
    );
}

else {

    standing2->recordHeadToHeadWin(
        participant1Id
    );
}

    return true;
}


// ============================================================
// SORT ROUND ROBIN STANDINGS
// ============================================================

void TournamentEngine::sortStandings(
    Tournament& tournament
) {
    sortStandingsList(
        tournament.getStandings(),
        tournament.getRules().getTieBreakMethod()
    );
}

void TournamentEngine::sortStandingsList(
    std::vector<Standing>& standings,
    TieBreakMethod tieBreak
) {


    // --------------------------------------------------------
    // STEP 1: First sort by tournament points
    // --------------------------------------------------------

    std::sort(
        standings.begin(),
        standings.end(),
        [](const Standing& a, const Standing& b) {

            if (
                a.getPoints() !=
                b.getPoints()
            ) {
                return a.getPoints() >
                       b.getPoints();
            }

            return a.getParticipantId() <
                   b.getParticipantId();
        }
    );


    // --------------------------------------------------------
    // STEP 2: Find groups with equal tournament points
    // --------------------------------------------------------

    std::size_t groupStart = 0;

    while (
        groupStart <
        standings.size()
    ) {

        std::size_t groupEnd =
            groupStart + 1;


        while (
            groupEnd < standings.size() &&
            standings[groupEnd].getPoints() ==
            standings[groupStart].getPoints()
        ) {

            groupEnd++;
        }


        // No tie to resolve
        if (
            groupEnd - groupStart <= 1
        ) {

            groupStart = groupEnd;

            continue;
        }


        // ----------------------------------------------------
        // Create a snapshot of the tied group
        // ----------------------------------------------------

        std::vector<Standing> tiedGroup(
            standings.begin() + groupStart,
            standings.begin() + groupEnd
        );


        // ----------------------------------------------------
        // HEAD-TO-HEAD
        // ----------------------------------------------------

        // ----------------------------------------------------
// HEAD-TO-HEAD
// ----------------------------------------------------

if (
    tieBreak ==
    TieBreakMethod::HEAD_TO_HEAD
) {

    // Store the head-to-head score for each
    // participant before sorting the group.
    //
    // Important:
    // We calculate these values first so that
    // std::sort() never reads from a vector
    // that it is simultaneously modifying.

    std::map<int, int> headToHeadScores;


    for (
        const Standing& participant :
        tiedGroup
    ) {

        int participantId =
            participant.getParticipantId();

        int headToHeadWins = 0;


        for (
            const Standing& opponent :
            tiedGroup
        ) {

            int opponentId =
                opponent.getParticipantId();


            if (
                participantId ==
                opponentId
            ) {

                continue;
            }


            if (
                participant.getHeadToHeadWins(
                    opponentId
                ) > 0
            ) {

                headToHeadWins++;
            }
        }


        headToHeadScores[participantId] =
            headToHeadWins;
    }


    // Now sort using the fixed head-to-head
    // scores calculated above.

    std::sort(
        tiedGroup.begin(),
        tiedGroup.end(),
        [&headToHeadScores](
            const Standing& a,
            const Standing& b
        ) {

            int aScore =
                headToHeadScores.at(
                    a.getParticipantId()
                );

            int bScore =
                headToHeadScores.at(
                    b.getParticipantId()
                );


            // More head-to-head wins comes first.

            if (
                aScore !=
                bScore
            ) {

                return aScore >
                       bScore;
            }


            // If head-to-head is tied,
            // use game difference.

            if (
                a.getGameDifference() !=
                b.getGameDifference()
            ) {

                return
                    a.getGameDifference() >
                    b.getGameDifference();
            }


            // Then point difference.

            if (
                a.getPointDifference() !=
                b.getPointDifference()
            ) {

                return
                    a.getPointDifference() >
                    b.getPointDifference();
            }


            // Final deterministic fallback.

            return
                a.getParticipantId() <
                b.getParticipantId();
        }
    );
}


        // ----------------------------------------------------
        // GAME DIFFERENCE
        // ----------------------------------------------------

        else if (
            tieBreak ==
            TieBreakMethod::GAME_DIFFERENCE
        ) {

            std::sort(
                tiedGroup.begin(),
                tiedGroup.end(),
                [](const Standing& a, const Standing& b) {

                    if (
                        a.getGameDifference() !=
                        b.getGameDifference()
                    ) {

                        return
                            a.getGameDifference() >
                            b.getGameDifference();
                    }


                    if (
                        a.getPointDifference() !=
                        b.getPointDifference()
                    ) {

                        return
                            a.getPointDifference() >
                            b.getPointDifference();
                    }


                    return
                        a.getParticipantId() <
                        b.getParticipantId();
                }
            );
        }


        // ----------------------------------------------------
        // POINT DIFFERENCE
        // ----------------------------------------------------

        else if (
            tieBreak ==
            TieBreakMethod::POINT_DIFFERENCE
        ) {

            std::sort(
                tiedGroup.begin(),
                tiedGroup.end(),
                [](const Standing& a, const Standing& b) {

                    if (
                        a.getPointDifference() !=
                        b.getPointDifference()
                    ) {

                        return
                            a.getPointDifference() >
                            b.getPointDifference();
                    }


                    if (
                        a.getGameDifference() !=
                        b.getGameDifference()
                    ) {

                        return
                            a.getGameDifference() >
                            b.getGameDifference();
                    }


                    return
                        a.getParticipantId() <
                        b.getParticipantId();
                }
            );
        }


        // ----------------------------------------------------
        // TOTAL POINTS
        // ----------------------------------------------------

        else if (
            tieBreak ==
            TieBreakMethod::TOTAL_POINTS
        ) {

            std::sort(
                tiedGroup.begin(),
                tiedGroup.end(),
                [](const Standing& a, const Standing& b) {

                    if (
                        a.getPointsScored() !=
                        b.getPointsScored()
                    ) {

                        return
                            a.getPointsScored() >
                            b.getPointsScored();
                    }


                    if (
                        a.getGameDifference() !=
                        b.getGameDifference()
                    ) {

                        return
                            a.getGameDifference() >
                            b.getGameDifference();
                    }


                    return
                        a.getParticipantId() <
                        b.getParticipantId();
                }
            );
        }


        // ----------------------------------------------------
        // Copy the sorted tied group back
        // ----------------------------------------------------

        std::copy(
            tiedGroup.begin(),
            tiedGroup.end(),
            standings.begin() + groupStart
        );


        groupStart = groupEnd;
    }
}


// ============================================================
// RECORD GENERIC RESULT
// ============================================================

bool TournamentEngine::recordResult(
    std::vector<Round>& rounds,
    int matchId,
    int winnerId
) {

    // Search for the match

    for (
        Round& round :
        rounds
    ) {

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

        match->setWinnerId(
            winnerId
        );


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


    return false;
}

bool TournamentEngine::recordResult(
    Tournament& tournament,
    int matchId,
    int winnerId,
    int loserId,
    bool isDraw,
    const std::string& scoreDataJsonStr
) {
    TournamentFormat format = tournament.getRules().getFormat();

    // 1. Delegated Formats: Double Elimination and Swiss
    if (format == TournamentFormat::DOUBLE_ELIMINATION || format == TournamentFormat::SWISS) {
        json scoreData = json::object();
        if (!scoreDataJsonStr.empty()) {
            try {
                scoreData = json::parse(scoreDataJsonStr);
            } catch (...) {
                return false;
            }
        }
        PythonEngineBridge defaultBridge;
        PythonEngineBridge* bridge = bridge_ ? bridge_ : &defaultBridge;
        auto res = bridge->recordResult(tournament, matchId, winnerId, loserId, isDraw, scoreData);
        return res.success;
    }

    // 2. Group Stage + Knockout (Native C++ with optional Python score validation)
    if (format == TournamentFormat::GROUP_KNOCKOUT) {
        Match* groupMatch = nullptr;
        for (Group& g : tournament.getGroups()) {
            for (Round& r : g.getRounds()) {
                groupMatch = r.findMatchById(matchId);
                if (groupMatch) break;
            }
            if (groupMatch) break;
        }

        if (groupMatch != nullptr) {
            if (groupMatch->getStatus() == MatchStatus::COMPLETED ||
                groupMatch->getStatus() == MatchStatus::CANCELLED) {
                return false;
            }
            int p1Id = groupMatch->getParticipant1Id();
            int p2Id = groupMatch->getParticipant2Id();
            if (p1Id == -1 || p2Id == -1) return false;

            if (!scoreDataJsonStr.empty()) {
                json scoreData = json::object();
                try {
                    scoreData = json::parse(scoreDataJsonStr);
                } catch (...) {
                    return false;
                }

                PythonEngineBridge defaultBridge;
                PythonEngineBridge* bridge = bridge_ ? bridge_ : &defaultBridge;
                bool allowDraws = sportAllowsDraws(tournament.getSport());
                auto valRes = bridge->validateScore(
                    tournament.getSport(),
                    p1Id,
                    p2Id,
                    scoreData,
                    allowDraws
                );
                if (!valRes.success || !valRes.data.has_value() || !valRes.data->isValid) {
                    return false;
                }
                int g1 = valRes.data->isDraw ? 0 : (valRes.data->winnerId == p1Id ? 1 : 0);
                int g2 = valRes.data->isDraw ? 0 : (valRes.data->winnerId == p2Id ? 1 : 0);
                return recordGroupMatchResult(
                    tournament,
                    matchId,
                    g1,
                    g2,
                    valRes.data->p1Score,
                    valRes.data->p2Score,
                    valRes.data->isDraw
                );
            }

            if (isDraw) {
                return recordGroupMatchResult(tournament, matchId, 0, 0, 0, 0, true);
            }
            if (winnerId == p1Id) {
                return recordGroupMatchResult(tournament, matchId, 1, 0, 1, 0, false);
            }
            if (winnerId == p2Id) {
                return recordGroupMatchResult(tournament, matchId, 0, 1, 0, 1, false);
            }
            return false;
        }
    }

    // 3. Native C++ Formats: Single Elimination, Round Robin, and Knockout stage of Group+Knockout
    int finalWinnerId = winnerId;
    int finalLoserId = loserId;
    bool finalIsDraw = isDraw;

    if (!scoreDataJsonStr.empty()) {
        json scoreData = json::object();
        try {
            scoreData = json::parse(scoreDataJsonStr);
        } catch (...) {
            return false;
        }

        // Locate match in tournament rounds
        Match* match = nullptr;
        for (Round& r : tournament.getRounds()) {
            match = r.findMatchById(matchId);
            if (match) break;
        }

        if (!match) return false;
        if (match->getStatus() == MatchStatus::COMPLETED) return false;
        if (match->getParticipant1Id() == -1 || match->getParticipant2Id() == -1) return false;

        PythonEngineBridge defaultBridge;
        PythonEngineBridge* bridge = bridge_ ? bridge_ : &defaultBridge;

        bool allowDraws = (format == TournamentFormat::ROUND_ROBIN);
        auto valRes = bridge->validateScore(
            tournament.getSport(),
            match->getParticipant1Id(),
            match->getParticipant2Id(),
            scoreData,
            allowDraws
        );

        if (!valRes.success || !valRes.data.has_value() || !valRes.data->isValid) {
            // Failed validation leaves tournament completely unchanged
            return false;
        }

        // Winner, loser, and draw state are derived authoritatively from validated score
        finalWinnerId = valRes.data->winnerId;
        finalLoserId = valRes.data->loserId;
        finalIsDraw = valRes.data->isDraw;

        if ((format == TournamentFormat::SINGLE_ELIMINATION || format == TournamentFormat::GROUP_KNOCKOUT) &&
            (finalIsDraw || finalWinnerId == -1)) {
            // Knockout matches cannot end in a draw
            return false;
        }

        // If Round Robin, update standings with points/games from validation if available
        if (format == TournamentFormat::ROUND_ROBIN) {
            int p1Score = valRes.data->p1Score;
            int p2Score = valRes.data->p2Score;
            return recordRoundRobinResult(
                tournament,
                matchId,
                (finalWinnerId == match->getParticipant1Id() ? 1 : 0),
                (finalWinnerId == match->getParticipant2Id() ? 1 : 0),
                p1Score,
                p2Score
            );
        }
    }

    // Native C++ Single Elimination / Knockout stage recordResult
    bool ok = recordResult(tournament.getRounds(), matchId, finalWinnerId);
    if (ok && format == TournamentFormat::GROUP_KNOCKOUT && getTournamentWinnerId(tournament) != -1) {
        tournament.setStatus(TournamentStatus::COMPLETED);
    }
    return ok;
}

// ============================================================
// SPORT DRAWS HELPER
// ============================================================

bool TournamentEngine::sportAllowsDraws(const std::string& sport) {
    std::string normalized;
    for (unsigned char c : sport) {
        if (std::isalnum(c)) {
            normalized.push_back(static_cast<char>(std::tolower(c)));
        }
    }
    return normalized == "football" ||
           normalized == "soccer" ||
           normalized == "hockey" ||
           normalized == "fieldhockey" ||
           normalized == "icehockey";
}

bool TournamentEngine::updateMatchInRounds(
    std::vector<Round>& rounds,
    int matchId,
    int winnerId,
    MatchStatus status
) {
    for (Round& round : rounds) {
        Match* match = round.findMatchById(matchId);
        if (match != nullptr) {
            match->setWinnerId(winnerId);
            match->setStatus(status);
            return true;
        }
    }
    return false;
}

// ============================================================
// GROUP STAGE + KNOCKOUT LIFECYCLE
// ============================================================

bool TournamentEngine::generateGroupStage(Tournament& tournament) {
    int numberOfGroups = tournament.getRules().getNumberOfGroups();
    int qualifiersPerGroup = tournament.getRules().getQualifiersPerGroup();

    if (numberOfGroups <= 0 || qualifiersPerGroup <= 0) {
        return false;
    }
    if (numberOfGroups * qualifiersPerGroup < 2) {
        return false;
    }

    std::vector<Group> groups = generateGroups(tournament);
    if (groups.empty()) {
        return false;
    }

    tournament.getGroups().clear();
    tournament.getRounds().clear();
    tournament.getStandings().clear();

    int nextRoundId = 1;
    int nextMatchId = 1;

    for (Group& group : groups) {
        std::vector<Round> groupRounds = generateRoundRobinRounds(
            group.getParticipants(),
            tournament.getTournamentId(),
            nextRoundId,
            nextMatchId,
            group.getGroupName() + " - Round "
        );

        for (const Round& r : groupRounds) {
            group.addRound(r);
            nextRoundId++;
            nextMatchId += static_cast<int>(r.getMatches().size());
        }

        for (Participant* p : group.getParticipants()) {
            if (p != nullptr) {
                group.addStanding(Standing(p->getId()));
            }
        }

        tournament.addGroup(group);
    }

    tournament.setStatus(TournamentStatus::ONGOING);
    return true;
}

bool TournamentEngine::recordGroupMatchResult(
    Tournament& tournament,
    int matchId,
    int participant1GamesWon,
    int participant2GamesWon,
    int participant1Points,
    int participant2Points,
    bool allowDraw
) {
    if (participant1GamesWon < 0 || participant2GamesWon < 0 ||
        participant1Points < 0 || participant2Points < 0) {
        return false;
    }

    Group* targetGroup = nullptr;
    Match* targetMatch = nullptr;

    for (Group& group : tournament.getGroups()) {
        for (Round& round : group.getRounds()) {
            Match* m = round.findMatchById(matchId);
            if (m != nullptr) {
                targetGroup = &group;
                targetMatch = m;
                break;
            }
        }
        if (targetMatch != nullptr) {
            break;
        }
    }

    if (targetGroup == nullptr || targetMatch == nullptr) {
        return false;
    }

    int p1Id = targetMatch->getParticipant1Id();
    int p2Id = targetMatch->getParticipant2Id();

    if (p1Id == -1 || p2Id == -1) {
        return false;
    }

    if (targetMatch->getStatus() == MatchStatus::COMPLETED ||
        targetMatch->getStatus() == MatchStatus::CANCELLED) {
        return false;
    }

    bool effectiveAllowDraw = allowDraw || sportAllowsDraws(tournament.getSport());
    bool isDraw = (participant1GamesWon == participant2GamesWon);
    if (isDraw && !effectiveAllowDraw) {
        return false;
    }

    Standing* s1 = nullptr;
    Standing* s2 = nullptr;
    for (Standing& s : targetGroup->getStandings()) {
        if (s.getParticipantId() == p1Id) s1 = &s;
        if (s.getParticipantId() == p2Id) s2 = &s;
    }

    if (s1 == nullptr || s2 == nullptr) {
        return false;
    }

    int winnerId = -1;
    if (!isDraw) {
        winnerId = (participant1GamesWon > participant2GamesWon) ? p1Id : p2Id;
    }

    targetMatch->setWinnerId(winnerId);
    targetMatch->setStatus(MatchStatus::COMPLETED);

    s1->addGames(participant1GamesWon, participant2GamesWon);
    s2->addGames(participant2GamesWon, participant1GamesWon);
    s1->addPoints(participant1Points, participant2Points);
    s2->addPoints(participant2Points, participant1Points);

    if (isDraw) {
        s1->recordDraw();
        s2->recordDraw();
    } else if (winnerId == p1Id) {
        s1->recordWin();
        s2->recordLoss();
        s1->recordHeadToHeadWin(p2Id);
    } else {
        s2->recordWin();
        s1->recordLoss();
        s2->recordHeadToHeadWin(p1Id);
    }

    sortStandingsList(
        targetGroup->getStandings(),
        tournament.getRules().getTieBreakMethod()
    );

    return true;
}

bool TournamentEngine::isGroupStageComplete(const Tournament& tournament) const {
    const std::vector<Group>& groups = tournament.getGroups();
    if (groups.empty()) {
        return false;
    }

    for (const Group& group : groups) {
        if (group.getRounds().empty()) {
            return false;
        }
        for (const Round& round : group.getRounds()) {
            for (const Match& match : round.getMatches()) {
                if (match.getStatus() != MatchStatus::COMPLETED &&
                    match.getStatus() != MatchStatus::CANCELLED) {
                    return false;
                }
            }
        }
    }

    return true;
}

std::vector<Participant*> TournamentEngine::qualifyParticipants(
    const Tournament& tournament
) const {
    std::vector<Participant*> qualified;

    if (!isGroupStageComplete(tournament)) {
        return qualified;
    }

    int qualifiersPerGroup = tournament.getRules().getQualifiersPerGroup();
    if (qualifiersPerGroup <= 0) {
        return qualified;
    }

    const std::vector<Group>& groups = tournament.getGroups();
    int numGroups = static_cast<int>(groups.size());
    if (numGroups * qualifiersPerGroup < 2) {
        return qualified;
    }

    // Rank each group's standings deterministically and collect [group][rank]
    std::vector<std::vector<Participant*>> groupQualifiers(numGroups);
    std::unordered_set<int> seenParticipantIds;

    for (int g = 0; g < numGroups; g++) {
        std::vector<Standing> sorted = groups[g].getStandings();
        sortStandingsList(sorted, tournament.getRules().getTieBreakMethod());

        if (static_cast<int>(sorted.size()) < qualifiersPerGroup) {
            return {};
        }

        for (int q = 0; q < qualifiersPerGroup; q++) {
            int pId = sorted[q].getParticipantId();
            Participant* p = tournament.findParticipantById(pId);
            if (p == nullptr || !seenParticipantIds.insert(pId).second) {
                return {};
            }
            groupQualifiers[g].push_back(p);
        }
    }

    // Order by rank tier: all 1st place teams, then all 2nd place teams, etc.
    // For odd group counts (e.g. 3 groups), rotate lower tiers if needed so Round 1
    // bracket pairings (seedPositions) avoid same-group rematches.
    int totalQualifiers = numGroups * qualifiersPerGroup;
    int bracketSize = nextPowerOfTwo(totalQualifiers);
    std::vector<int> seedPositions = generateSeedPositions(bracketSize);

    std::vector<std::vector<int>> tiers(qualifiersPerGroup, std::vector<int>(numGroups));
    for (int q = 0; q < qualifiersPerGroup; q++) {
        for (int g = 0; g < numGroups; g++) {
            tiers[q][g] = g;
        }
    }

    // Deterministically try shifting tiers > 0 if any Round 1 pair shares a group
    if (numGroups > 1 && qualifiersPerGroup > 1) {
        auto hasSameGroupR1Pair = [&](const std::vector<std::vector<int>>& candidateTiers) {
            std::vector<int> seedToGroup(totalQualifiers, -1);
            int idx = 0;
            for (int q = 0; q < qualifiersPerGroup; q++) {
                for (int g = 0; g < numGroups; g++) {
                    seedToGroup[idx++] = candidateTiers[q][g];
                }
            }
            for (int i = 0; i < bracketSize; i += 2) {
                int s1 = seedPositions[i];
                int s2 = seedPositions[i + 1];
                if (s1 <= totalQualifiers && s2 <= totalQualifiers) {
                    if (seedToGroup[s1 - 1] == seedToGroup[s2 - 1]) {
                        return true;
                    }
                }
            }
            return false;
        };

        if (hasSameGroupR1Pair(tiers)) {
            for (int shift = 1; shift < numGroups; shift++) {
                std::vector<std::vector<int>> shifted = tiers;
                for (int q = 1; q < qualifiersPerGroup; q++) {
                    for (int g = 0; g < numGroups; g++) {
                        shifted[q][g] = tiers[q][(g + shift * q) % numGroups];
                    }
                }
                if (!hasSameGroupR1Pair(shifted)) {
                    tiers = shifted;
                    break;
                }
            }
        }
    }

    qualified.reserve(totalQualifiers);
    for (int q = 0; q < qualifiersPerGroup; q++) {
        for (int g = 0; g < numGroups; g++) {
            int groupIdx = tiers[q][g];
            qualified.push_back(groupQualifiers[groupIdx][q]);
        }
    }

    return qualified;
}

bool TournamentEngine::generateKnockoutStage(Tournament& tournament) {
    if (!isGroupStageComplete(tournament)) {
        return false;
    }

    // Prevent duplicate knockout generation
    if (!tournament.getRounds().empty()) {
        return false;
    }

    std::vector<Participant*> qualified = qualifyParticipants(tournament);
    if (qualified.size() < 2) {
        return false;
    }

    int maxRoundId = 0;
    int maxMatchId = 0;
    for (const Group& group : tournament.getGroups()) {
        for (const Round& round : group.getRounds()) {
            if (round.getRoundId() > maxRoundId) {
                maxRoundId = round.getRoundId();
            }
            for (const Match& match : round.getMatches()) {
                if (match.getMatchId() > maxMatchId) {
                    maxMatchId = match.getMatchId();
                }
            }
        }
    }

    std::vector<Round> knockoutRounds = generateKnockoutFromSeededParticipants(
        qualified,
        tournament.getTournamentId(),
        maxRoundId + 1,
        maxMatchId + 1,
        "Knockout "
    );

    if (knockoutRounds.empty()) {
        return false;
    }

    for (const Round& round : knockoutRounds) {
        tournament.addRound(round);
    }

    return true;
}

int TournamentEngine::getTournamentWinnerId(const Tournament& tournament) const {
    const std::vector<Round>& rounds = tournament.getRounds();
    if (rounds.empty()) {
        return -1;
    }

    const Round& finalRound = rounds.back();
    if (finalRound.getMatches().size() != 1) {
        return -1;
    }

    const Match& finalMatch = finalRound.getMatches().front();
    if (finalMatch.getStatus() != MatchStatus::COMPLETED) {
        return -1;
    }

    return finalMatch.getWinnerId();
}