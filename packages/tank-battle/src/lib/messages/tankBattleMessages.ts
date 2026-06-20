import type { BaseMessage } from 'multiplayer-framework/shared';
import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';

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

export interface TankBattleGameUpdateMessage extends BaseMessage {
    type: 'gameUpdate';
    gameId: string;
    gameState: TankBattleState;
    lastUpdateAt?: number;
}

export interface TankBattlePositionUpdateMessage extends BaseMessage {
    type: 'positionUpdate';
    gameId: string;
    tick: number;
    tanks: Array<{ slotIndex: number; x: number; y: number; angle: number; vx: number; vy: number }>;
    bullets: Array<{ id: string; x: number; y: number }>;
}

export type TankBattleOutgoingMessage = TankBattleInputMessage | TankBattlePositionUpdateMessage | BaseMessage;
