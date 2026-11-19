import type { BaseMessage, GameActionMessage, GameSnapshotMessage } from 'multiplayer-framework/shared';
import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';
import type { SpaceWarAction } from '#lib/game/actions/types.js';

export interface SpaceWarSubmitActionMessage extends BaseMessage {
    type: 'submitAction';
    action: SpaceWarAction;
}

export type SpaceWarGameSnapshotMessage = GameSnapshotMessage<SpaceWarState>;

export type SpaceWarGameActionMessage = GameActionMessage<SpaceWarAction>;

export type SpaceWarOutgoingMessage = SpaceWarSubmitActionMessage | BaseMessage;
