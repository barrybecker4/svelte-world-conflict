import type { BaseMessage, GameActionMessage, GameSnapshotMessage } from 'multiplayer-framework/shared';
import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
import type { TankBattleAction } from '#lib/game/actions/types.js';

export interface TankBattleSubmitActionMessage extends BaseMessage {
    type: 'submitAction';
    action: TankBattleAction;
}

export type TankBattleGameSnapshotMessage = GameSnapshotMessage<TankBattleState>;

export type TankBattleGameActionMessage = GameActionMessage<TankBattleAction>;

export type TankBattleOutgoingMessage = TankBattleSubmitActionMessage | BaseMessage;
