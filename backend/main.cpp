#include <iostream>
#include <vector>

#include "include/models/Player.h"
#include "include/models/Team.h"

int main() {

    // Create a Player
    Player player1(1, "Rahul", 5, 1825.5);

    // Create another Player
    Player player2(2, "Amit", 12, 1710.0);

    // Create a Team using the players' IDs
    std::vector<int> members = {1, 2};

    Team team1(101, "Rahul-Amit", members);

    // Display Player information
    std::cout << "PLAYER INFORMATION\n";
    std::cout << "Name: " << player1.getName() << "\n";
    std::cout << "Ranking: " << player1.getRanking() << "\n";
    std::cout << "Rating: " << player1.getRating() << "\n";

    std::cout << "\nTEAM INFORMATION\n";
    std::cout << "Team Name: " << team1.getName() << "\n";
    std::cout << "Number of Members: "
              << team1.getMemberIds().size() << "\n";

    return 0;
}