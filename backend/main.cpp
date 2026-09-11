#include <iostream>

#include "sports/BadmintonMatch.h"

int main() {

    BadmintonMatch match(101, 102);

    std::cout << "BADMINTON MATCH TEST\n";
    std::cout << "--------------------\n";

    match.addGameResult(21, 18);

    std::cout << "Game 1: 21-18\n";

    match.addGameResult(19, 21);

    std::cout << "Game 2: 19-21\n";

    match.addGameResult(21, 16);

    std::cout << "Game 3: 21-16\n";

    std::cout << "\nMatch Winner: "
              << match.getMatchWinner()
              << "\n";

    std::cout << "Total Games: "
              << match.getGames().size()
              << "\n";

    return 0;
}