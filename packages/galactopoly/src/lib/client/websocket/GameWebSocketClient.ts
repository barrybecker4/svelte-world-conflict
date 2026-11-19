/**
 * WebSocket types for Galactopoly action-sync
 */
import type { GameActionMessage, GameSnapshotMessage } from 'multiplayer-framework/shared';
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import type { GalactopolyWireAction } from '#lib/game/actions/types.js';
import type { ReduceGalactopolyResult } from '#lib/game/actions/reduce.js';

export type GalactopolyGameActionMessage = GameActionMessage<GalactopolyWireAction>;
export type GalactopolyGameSnapshotMessage = GameSnapshotMessage<GalactopolyGameStateData> & {
    presentation?: ReduceGalactopolyResult;
};
