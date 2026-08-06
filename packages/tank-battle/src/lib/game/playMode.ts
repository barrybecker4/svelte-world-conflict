import {
    resolveTickRoomPlayMode,
    type TickRoomPlayMode
} from 'multiplayer-framework/shared';

/** How an ACTIVE Tank Battle match is simulated. */
export type TankBattlePlayMode = TickRoomPlayMode;

/** ≤1 human (AI seats allowed) → browser-authoritative; otherwise Tick Room DO. */
export function resolvePlayMode(players: Array<{ isAI?: boolean }>): TankBattlePlayMode {
    return resolveTickRoomPlayMode(players);
}
