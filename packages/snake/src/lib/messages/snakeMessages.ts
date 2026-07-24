import type { BaseMessage, GameActionMessage, GameSnapshotMessage } from 'multiplayer-framework/shared';
import type { SnakeState } from '$lib/game/entities/gameTypes';
import type { SnakeAction } from '$lib/game/actions/types';

export interface SnakeSubmitActionMessage extends BaseMessage {
    type: 'submitAction';
    action: SnakeAction;
}

export type SnakeGameSnapshotMessage = GameSnapshotMessage<SnakeState>;

export type SnakeGameActionMessage = GameActionMessage<SnakeAction>;

export type SnakeOutgoingMessage = SnakeSubmitActionMessage | BaseMessage;
