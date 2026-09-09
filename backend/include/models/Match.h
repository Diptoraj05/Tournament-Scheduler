#ifndef MATCH_H
#define MATCH_H

enum class MatchStatus {
    PENDING,
    SCHEDULED,
    LIVE,
    COMPLETED,
    POSTPONED,
    CANCELLED
};


class Match {

private:

    int matchId;
    int roundId;
    int matchNumber;

    // Tournament participant IDs.
    // -1 means the participant is not known yet.
    int participant1Id;
    int participant2Id;

    // IDs of matches whose winners feed into this match.
    // -1 means there is no dependency.
    int sourceMatch1Id;
    int sourceMatch2Id;

    int winnerId;

    MatchStatus status;


public:

    Match(
        int matchId,
        int roundId,
        int matchNumber
    )
        : matchId(matchId),
          roundId(roundId),
          matchNumber(matchNumber),
          participant1Id(-1),
          participant2Id(-1),
          sourceMatch1Id(-1),
          sourceMatch2Id(-1),
          winnerId(-1),
          status(MatchStatus::PENDING) {}


    int getMatchId() const {
        return matchId;
    }

    int getRoundId() const {
        return roundId;
    }

    int getMatchNumber() const {
        return matchNumber;
    }


    int getParticipant1Id() const {
        return participant1Id;
    }

    int getParticipant2Id() const {
        return participant2Id;
    }


    int getSourceMatch1Id() const {
        return sourceMatch1Id;
    }

    int getSourceMatch2Id() const {
        return sourceMatch2Id;
    }


    int getWinnerId() const {
        return winnerId;
    }


    MatchStatus getStatus() const {
        return status;
    }


    void setParticipant1Id(int participantId) {
        participant1Id = participantId;
    }

    void setParticipant2Id(int participantId) {
        participant2Id = participantId;
    }


    void setSourceMatch1Id(int matchId) {
        sourceMatch1Id = matchId;
    }

    void setSourceMatch2Id(int matchId) {
        sourceMatch2Id = matchId;
    }


    void setWinnerId(int participantId) {
        winnerId = participantId;
    }


    void setStatus(MatchStatus newStatus) {
        status = newStatus;
    }
};

#endif