import { PLAYER_COLORS } from '../constants';
import type { GameRecord, Player } from '../types';
import { activateGameFromLobby, isLobbyReadyToStart } from './startFromLobby';

export function applyJoin(game: GameRecord, playerName: string, joinSlot: number): Player {
    const newPlayer: Player = {
        slotIndex: joinSlot,
        name: playerName,
        color: PLAYER_COLORS[joinSlot] ?? PLAYER_COLORS[0]!,
        isAI: false
    };
    game.players = game.players.map(p => (p.slotIndex === joinSlot ? newPlayer : p));
    if (isLobbyReadyToStart(game)) {
        activateGameFromLobby(game, Date.now());
    }
    return newPlayer;
}
