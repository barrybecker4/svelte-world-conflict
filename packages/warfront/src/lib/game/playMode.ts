import {
    resolveTickRoomPlayMode,
    type TickRoomPlayMode
} from 'multiplayer-framework/shared';

/** How an ACTIVE Warfront match is simulated. */
export type WarfrontPlayMode = TickRoomPlayMode;

/** ≤1 human (AI seats allowed) → browser-authoritative; otherwise Tick Room DO. */
export function resolvePlayMode(players: Array<{ isAI?: boolean }>): WarfrontPlayMode {
    return resolveTickRoomPlayMode(players);
}
