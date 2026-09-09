#ifndef TEAM_H
#define TEAM_H

#include "Participant.h"
#include<vector>
class Team : public Participant {

private:
    std::vector<int> memberIds;

public:

    Team(
        int id,
        const std::string& name,
        const std::vector<int>& memberIds
    )
        : Participant(id, name, ParticipantType::TEAM),
          memberIds(memberIds) {}

    std::vector<int> getMemberIds() const {
        return memberIds;
    }
    double getRankingValue() const override {
    return 0;
}
};

#endif