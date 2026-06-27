import type { BaseMessage, GameActionMessage, GameSnapshotMessage } from 'multiplayer-framework/shared';
import type { TankBattleState } from '$lib/game/entities/gameTypes';
import type { TankBattleAction } from '$lib/game/actions/types';

export interface TankBattleSubmitActionMessage extends BaseMessage {
    type: 'submitAction';
    action: TankBattleAction;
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

export type TankBattleOutgoingMessage = TankBattleSubmitActionMessage | BaseMessage;
