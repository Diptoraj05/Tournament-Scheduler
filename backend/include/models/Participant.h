#ifndef PARTICIPANT_H
#define PARTICIPANT_H

#include <string>

enum class ParticipantType {
    PLAYER,
    TEAM
};

class Participant {

protected:
    int id;
    std::string name;
    ParticipantType type;

public:

    Participant(
        int id,
        const std::string& name,
        ParticipantType type
    )
        : id(id),
          name(name),
          type(type) {}

    virtual ~Participant() = default;

    int getId() const {
        return id;
    }

    std::string getName() const {
        return name;
    }

    ParticipantType getType() const {
        return type;
    }

    virtual double getRankingValue() const = 0;
};

#endif