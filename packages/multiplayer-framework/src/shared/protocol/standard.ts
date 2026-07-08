import type { GameActionMessage, GameSnapshotMessage } from './actionSync';
import type {
    ErrorMessage,
    GameEndedMessage,
    GameStartedMessage,
    GameUpdateMessage,
    PingMessage,
    PlayerJoinedMessage,
    PongMessage,
    SubscribedMessage,
    SubscribeMessage,
    UnsubscribedMessage,
    UnsubscribeMessage
} from './messages';
import type { LobbyUpdateMessage } from './lobby';

export type StandardMessage<TGameState = unknown, TAction = unknown> =
    | SubscribeMessage
    | SubscribedMessage
    | UnsubscribeMessage
    | UnsubscribedMessage
    | PingMessage
    | PongMessage
    | ErrorMessage
    | GameUpdateMessage<TGameState>
    | GameStartedMessage<TGameState>
    | PlayerJoinedMessage<TGameState>
    | GameEndedMessage<TGameState>
    | LobbyUpdateMessage
    | GameSnapshotMessage<TGameState>
    | GameActionMessage<TAction>;
