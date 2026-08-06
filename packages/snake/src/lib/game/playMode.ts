import {
    resolveTickRoomPlayMode,
    type TickRoomPlayMode
} from 'multiplayer-framework/shared';

/** How an ACTIVE Snake match is simulated. */
export type SnakePlayMode = TickRoomPlayMode;

/** ≤1 human (AI seats allowed) → browser-authoritative; otherwise Tick Room DO. */
export function resolvePlayMode(players: Array<{ isAI?: boolean }>): SnakePlayMode {
    return resolveTickRoomPlayMode(players);
}
