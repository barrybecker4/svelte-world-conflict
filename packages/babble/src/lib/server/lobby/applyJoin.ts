import { createNamedSeatLobbyReadyApplyJoin } from 'multiplayer-framework/server';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import type { GameRecord, Player } from '#lib/game/types.js';
import { activateGameFromLobby, isLobbyReadyToStart } from '#lib/game/lobby/startFromLobby.js';

export const applyJoin = createNamedSeatLobbyReadyApplyJoin<GameRecord, Player>({
    colors: PLAYER_COLORS,
    isLobbyReadyToStart,
    activateGameFromLobby
});
