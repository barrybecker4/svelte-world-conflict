import { createNamedSeatLobbyReadyApplyJoin } from 'multiplayer-framework/server';
import { PLAYER_COLORS } from '$lib/game/constants';
import type { GameRecord, Player } from '$lib/game/types';
import { activateGameFromLobby, isLobbyReadyToStart } from '$lib/game/lobby/startFromLobby';

export const applyJoin = createNamedSeatLobbyReadyApplyJoin<GameRecord, Player>({
    colors: PLAYER_COLORS,
    isLobbyReadyToStart,
    activateGameFromLobby
});
