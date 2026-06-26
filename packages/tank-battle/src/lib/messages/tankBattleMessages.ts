import type { BaseMessage, GameActionMessage, GameSnapshotMessage } from 'multiplayer-framework/shared';
import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';
import type { TankBattleAction } from '$lib/game/actions/types';

export interface TankBattleInputMessage extends BaseMessage {
    type: 'input';
    slotIndex: number;
    input: TankInput;
    seq: number;
}

export interface TankBattleInputAckMessage extends BaseMessage {
    type: 'inputAck';
    seq: number;
    serverTick: number;
}

export type TankBattleGameSnapshotMessage = GameSnapshotMessage<TankBattleState>;

export type TankBattleGameActionMessage = GameActionMessage<TankBattleAction>;

/** @deprecated Use gameSnapshot */
export interface TankBattleGameUpdateMessage extends BaseMessage {
    type: 'gameUpdate';
    gameId: string;
    gameState: TankBattleState;
    lastUpdateAt?: number;
}

export type TankBattleOutgoingMessage = TankBattleInputMessage | BaseMessage;
