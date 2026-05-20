import type { GameRecord, PlayerSetup } from '../types';

export function setPlayerSetup(game: GameRecord, slotIndex: number, setup: PlayerSetup): void {
    if (!game.playerSetups) game.playerSetups = {};
    game.playerSetups[String(slotIndex)] = setup;
}

export function getPlayerSetup(game: GameRecord, slotIndex: number): PlayerSetup | undefined {
    return game.playerSetups?.[String(slotIndex)];
}
