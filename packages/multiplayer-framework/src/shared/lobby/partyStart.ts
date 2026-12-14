/**
 * Helpers for party-style "Play with friends" / host-start lobbies.
 */

export type JoinableLobbyRow = {
    gameId: string;
    createdAt: number;
    playerCount: number;
    maxPlayers: number;
    status?: string;
};

/**
 * Newest PENDING lobby that still has an open seat (createdAt descending).
 */
export function pickNewestJoinableLobby<T extends JoinableLobbyRow>(games: T[]): T | null {
    const sorted = [...games].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return sorted.find(g => g.playerCount < g.maxPlayers) ?? null;
}

export type PartySeatSlot = {
    slotIndex: number;
    type: 'Set' | 'Open' | 'AI' | 'Disabled';
    name?: string;
};

/**
 * Host in seat 0, remaining seats Open — for Quick Play / Host a game defaults.
 */
export function buildPartyOpenSeatSlots(seatCount: number, hostName: string): PartySeatSlot[] {
    const n = Math.max(2, Math.floor(seatCount));
    const slots: PartySeatSlot[] = [{ slotIndex: 0, type: 'Set', name: hostName }];
    for (let i = 1; i < n; i++) {
        slots.push({ slotIndex: i, type: 'Open' });
    }
    return slots;
}
