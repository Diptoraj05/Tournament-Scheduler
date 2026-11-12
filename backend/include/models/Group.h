#ifndef GROUP_H
#define GROUP_H

#include <string>
#include <vector>

#include "Participant.h"
#include "Round.h"
#include "Standing.h"


class Group {

private:

    int groupId;
    std::string groupName;

    std::vector<Participant*> participants;

    std::vector<Round> rounds;

    std::vector<Standing> standings;


public:

    Group(
        int groupId,
        const std::string& groupName
    )
        : groupId(groupId),
          groupName(groupName) {}


    int getGroupId() const {
        return groupId;
    }


    std::string getGroupName() const {
        return groupName;
    }


    void addParticipant(
        Participant* participant
    ) {

        if (participant != nullptr) {
            participants.push_back(participant);
        }
    }


    const std::vector<Participant*>&
    getParticipants() const {

        return participants;
    }


    void addRound(
        const Round& round
    ) {

        rounds.push_back(round);
    }


    std::vector<Round>&
    getRounds() {

        return rounds;
    }


    const std::vector<Round>&
    getRounds() const {

        return rounds;
    }


    void addStanding(
        const Standing& standing
    ) {

        standings.push_back(standing);
    }


    std::vector<Standing>&
    getStandings() {

        return standings;
    }


    const std::vector<Standing>&
    getStandings() const {

        return standings;
    }
};

#endif