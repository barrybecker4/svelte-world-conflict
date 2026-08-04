/** How an ACTIVE Snake match is simulated. */
export type SnakePlayMode = 'local' | 'room';

/** ≤1 human (AI seats allowed) → browser-authoritative; otherwise Tick Room DO. */
export function resolvePlayMode(players: Array<{ isAI?: boolean }>): SnakePlayMode {
    const humans = players.filter(p => !p.isAI).length;
    return humans <= 1 ? 'local' : 'room';
}
