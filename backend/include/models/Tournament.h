#ifndef TOURNAMENT_H
#define TOURNAMENT_H

#include <string>
#include <vector>

#include "Participant.h"
#include "TournamentRules.h"
#include "Round.h"


enum class TournamentStatus {
    DRAFT,
    REGISTRATION_OPEN,
    REGISTRATION_CLOSED,
    ONGOING,
    COMPLETED,
    CANCELLED
};


class Tournament {

private:

    int tournamentId;

    std::string name;
    std::string sport;
    std::string category;

    TournamentStatus status;

    TournamentRules rules;

    std::vector<Participant*> participants;
    std::vector<Round> rounds;


public:

    Tournament(
        int tournamentId,
        const std::string& name,
        const std::string& sport,
        const std::string& category,
        const TournamentRules& rules
    )
        : tournamentId(tournamentId),
          name(name),
          sport(sport),
          category(category),
          status(TournamentStatus::DRAFT),
          rules(rules) {}


    int getTournamentId() const {
        return tournamentId;
    }


    std::string getName() const {
        return name;
    }


    std::string getSport() const {
        return sport;
    }


    std::string getCategory() const {
        return category;
    }


    TournamentStatus getStatus() const {
        return status;
    }


    void setStatus(TournamentStatus newStatus) {
        status = newStatus;
    }


    const TournamentRules& getRules() const {
        return rules;
    }


    void addParticipant(Participant* participant) {

        if (participant != nullptr) {
            participants.push_back(participant);
        }
    }


    const std::vector<Participant*>& getParticipants() const {
        return participants;
    }

    Participant* findParticipantById(int participantId) const {
    for (Participant* participant : participants) {

        if (participant != nullptr &&
            participant->getId() == participantId) {

            return participant;
        }
    }

    return nullptr;
}

    void addRound(const Round& round) {
        rounds.push_back(round);
    }


    const std::vector<Round>& getRounds() const {
        return rounds;
    }
};

#endif