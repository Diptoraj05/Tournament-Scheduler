#ifndef PLAYER_H
#define PLAYER_H

#include "Participant.h"

class Player : public Participant {

private:
    int ranking;
    double rating;

public:

    Player(
        int id,
        const std::string& name,
        int ranking,
        double rating
    )
        : Participant(id, name, ParticipantType::PLAYER),
          ranking(ranking),
          rating(rating) {}

    int getRanking() const {
        return ranking;
    }

    double getRating() const {
        return rating;
    }
    double getRankingValue() const override {
    return ranking;
}
};

#endif