/** How an ACTIVE Tick Room match is simulated. */
export type TickRoomPlayMode = 'local' | 'room';

/** ≤1 human (AI seats allowed) → browser-authoritative; otherwise Tick Room DO. */
export function resolveTickRoomPlayMode(players: Array<{ isAI?: boolean }>): TickRoomPlayMode {
    const humans = players.filter(p => !p.isAI).length;
    return humans <= 1 ? 'local' : 'room';
}
