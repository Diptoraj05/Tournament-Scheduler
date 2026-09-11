#include "sports/BadmintonMatch.h"

bool BadmintonMatch::addGameResult(int score1, int score2) {

    // Match already finished
    if (matchWinner != -1) {
        return false;
    }

    // Invalid scores
    if (score1 < 0 || score2 < 0) {
        return false;
    }

    // Game must actually be finished
    if (!rules.isGameFinished(score1, score2)) {
        return false;
    }

    BadmintonGame game;

    game.score1 = score1;
    game.score2 = score2;

    int gameWinner = rules.getGameWinner(score1, score2);

    if (gameWinner == 1) {
        game.winner = participant1Id;
    }
    else if (gameWinner == 2) {
        game.winner = participant2Id;
    }
    else {
        return false;
    }

    games.push_back(game);

    // Count games won by each participant
    int p1Wins = 0;
    int p2Wins = 0;

    for (const BadmintonGame& g : games) {

        if (g.winner == participant1Id) {
            p1Wins++;
        }
        else if (g.winner == participant2Id) {
            p2Wins++;
        }
    }

    // Best of 3 → first to 2 games
    if (p1Wins == rules.getGamesToWin()) {
        matchWinner = participant1Id;
    }
    else if (p2Wins == rules.getGamesToWin()) {
        matchWinner = participant2Id;
    }

    return true;
}