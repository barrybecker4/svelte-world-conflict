import {
    resolveTickRoomPlayMode,
    type TickRoomPlayMode
} from 'multiplayer-framework/shared';

/** How an ACTIVE Web Hockey match is simulated. */
export type WebHockeyPlayMode = TickRoomPlayMode;

/** ≤1 human (AI seats allowed) → browser-authoritative; otherwise Tick Room DO. */
export function resolvePlayMode(players: Array<{ isAI?: boolean }>): WebHockeyPlayMode {
    return resolveTickRoomPlayMode(players);
}
