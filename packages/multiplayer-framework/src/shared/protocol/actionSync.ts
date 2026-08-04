/**
 * Action-sync wire protocol types.
 */

import type { BaseMessage, GameStateMessage } from './messages';

export interface GameSnapshotMessage<TState = unknown> extends GameStateMessage<TState> {
    type: 'gameSnapshot';
    seq: number;
    /** Present when the room uses client-driven ticks (action relay). */
    tickDrive?: 'server' | 'client';
    matchStartAt?: number;
    tickMs?: number;
    checksumIntervalTicks?: number;
}

export interface GameActionMessage<TAction = unknown> extends BaseMessage {
    type: 'gameAction';
    gameId: string;
    seq: number;
    action: TAction;
    lastUpdateAt?: number;
}

/** @internal Reserved for future catch-up; not part of StandardMessage yet. */
export interface CatchUpResponseMessage<TAction = unknown, TState = unknown> extends BaseMessage {
    type: 'catchUp';
    gameId: string;
    fromSeq: number;
    actions: TAction[];
    snapshot?: TState;
    snapshotSeq?: number;
}

/** @internal Reserved for future catch-up; not part of StandardMessage yet. */
export interface CatchUpRequestMessage extends BaseMessage {
    type: 'catchUpRequest';
    gameId: string;
    sinceSeq: number;
}
