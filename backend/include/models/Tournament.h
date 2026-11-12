#ifndef TOURNAMENT_H
#define TOURNAMENT_H

#include <string>
#include <vector>

#include "Participant.h"
#include "TournamentRules.h"
#include "Round.h"
#include "Standing.h"
#include "Group.h"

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
    std::vector<Standing> standings;
    std::vector<Group> groups;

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


    // Non-const version
    // Used when the tournament engine needs to modify rounds.
    std::vector<Round>& getRounds() {
        return rounds;
    }


    // Const version
    // Used when the rounds only need to be read.
    const std::vector<Round>& getRounds() const {
        return rounds;
    }


    // Non-const version
    // Used when standings need to be modified.
    std::vector<Standing>& getStandings() {
        return standings;
    }


    // Const version
    // Used when standings only need to be read.
    const std::vector<Standing>& getStandings() const {
        return standings;
    }

    void addGroup(const Group& group) {
    groups.push_back(group);
}

std::vector<Group>& getGroups() {
    return groups;
}

const std::vector<Group>& getGroups() const {
    return groups;
}

};

#endif