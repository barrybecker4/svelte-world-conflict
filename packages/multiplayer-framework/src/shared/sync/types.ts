/**
 * Action-sync wire protocol types.
 * Games plug in their own action unions; the framework supplies envelopes and seq semantics.
 */

import type { BaseMessage, GameStateMessage } from '../types';

/** Authoritative checkpoint — replaces or bootstraps client state at `seq`. */
export interface GameSnapshotMessage<TState = unknown> extends GameStateMessage<TState> {
    type: 'gameSnapshot';
    seq: number;
}

/** One deterministic command applied in order by server and clients. */
export interface GameActionMessage<TAction = unknown> extends BaseMessage {
    type: 'gameAction';
    gameId: string;
    seq: number;
    action: TAction;
    lastUpdateAt?: number;
}

/** Catch-up bundle (future games; tank-battle v1 uses snapshot-on-subscribe). */
export interface CatchUpResponseMessage<TAction = unknown, TState = unknown> extends BaseMessage {
    type: 'catchUp';
    gameId: string;
    fromSeq: number;
    actions: TAction[];
    snapshot?: TState;
    snapshotSeq?: number;
}

export interface CatchUpRequestMessage extends BaseMessage {
    type: 'catchUpRequest';
    gameId: string;
    sinceSeq: number;
}
