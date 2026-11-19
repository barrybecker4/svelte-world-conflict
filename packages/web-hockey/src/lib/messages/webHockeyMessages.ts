import type { BaseMessage, GameActionMessage, GameSnapshotMessage } from 'multiplayer-framework/shared';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
import type { WebHockeyAction } from '#lib/game/actions/types.js';

export interface WebHockeySubmitActionMessage extends BaseMessage {
    type: 'submitAction';
    action: WebHockeyAction;
}

export type WebHockeyGameSnapshotMessage = GameSnapshotMessage<WebHockeyState>;

export type WebHockeyGameActionMessage = GameActionMessage<WebHockeyAction>;

export type WebHockeyOutgoingMessage = WebHockeySubmitActionMessage | BaseMessage;
