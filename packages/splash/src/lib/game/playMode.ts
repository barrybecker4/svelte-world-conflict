import {
    resolveTickRoomPlayMode,
    type TickRoomPlayMode
} from 'multiplayer-framework/shared';

/** How an ACTIVE Splash match is simulated. */
export type SplashPlayMode = TickRoomPlayMode;

/** ≤1 human (AI seats allowed) → browser-authoritative; otherwise Tick Room DO. */
export function resolvePlayMode(players: Array<{ isAI?: boolean }>): SplashPlayMode {
    return resolveTickRoomPlayMode(players);
}
