import { createNamedSeatLobbyReadyApplyJoin } from 'multiplayer-framework/server';
import { PLAYER_COLORS } from '../constants';
import type { GameRecord, Player } from '../types';
import { activateGameFromLobby, isLobbyReadyToStart } from './startFromLobby';

export const applyJoin = createNamedSeatLobbyReadyApplyJoin<GameRecord, Player>({
    colors: PLAYER_COLORS,
    isLobbyReadyToStart,
    activateGameFromLobby
});
