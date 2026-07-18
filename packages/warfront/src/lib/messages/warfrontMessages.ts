import type { BaseMessage, GameActionMessage, GameSnapshotMessage } from 'multiplayer-framework/shared';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import type { WarfrontAction } from '$lib/game/actions/types';

export interface WarfrontSubmitActionMessage extends BaseMessage {
    type: 'submitAction';
    action: WarfrontAction;
}

export type WarfrontGameSnapshotMessage = GameSnapshotMessage<WarfrontState>;

export type WarfrontGameActionMessage = GameActionMessage<WarfrontAction>;

export type WarfrontOutgoingMessage = WarfrontSubmitActionMessage | BaseMessage;
