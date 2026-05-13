import type { GameRecord } from './types';
import { buildQuestionDeck } from './questionBank';
import { beginAnsweringPhase, initScoresForPlayers } from './phases';

export function isLobbyReadyToStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    if (game.players.length === 0) return false;
    return game.players.every((p) => p.name.trim().length > 0);
}

export function activateGameFromLobby(game: GameRecord, now: number): void {
    game.status = 'ACTIVE';
    game.fermi.questionDeckIds = buildQuestionDeck(game.fermi.difficulty, game.fermi.totalRounds);
    initScoresForPlayers(game);
    beginAnsweringPhase(game, now);
}
