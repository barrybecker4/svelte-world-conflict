export function findPlayerSlotByName(
    players: Array<{ slotIndex: number; name?: string | null }>,
    playerName: string | null | undefined
): number | null {
    const trimmed = playerName?.trim();
    if (!trimmed) {
        return null;
    }
    const match = players.find(p => p.name?.trim() === trimmed);
    return match?.slotIndex ?? null;
}

/** Prefer name match so "You" stays correct even if slot index drifts. */
export function isCurrentPlayerForSlot(options: {
    slotIndex: number;
    slotPlayerName?: string | null;
    currentPlayerName?: string | null;
    currentPlayerId?: number | null;
}): boolean {
    const name = options.currentPlayerName?.trim();
    const slotName = options.slotPlayerName?.trim();
    if (name && slotName) {
        return name === slotName;
    }
    return options.currentPlayerId != null && options.currentPlayerId === options.slotIndex;
}

export interface NamedSeatPlayer {
    slotIndex: number;
    name?: string;
}

export interface PendingPlayerSlot {
    slotIndex: number;
    type: string;
    name?: string;
    /** Rematch: name of the player who held this seat last game (see openAbsentHumanRematchSlots). */
    reservedFor?: string;
}

export interface PendingConfigurationLike {
    playerSlots?: PendingPlayerSlot[];
    hostSlotIndex?: number;
}

/** Returns the `slotIndex` of the first unnamed seat, or -1 when full. */
export function findFirstEmptyNamedSeat(players: NamedSeatPlayer[]): number {
    const empty = players.find(p => !p.name?.trim());
    return empty ? empty.slotIndex : -1;
}

export function findFirstOpenConfiguredSlot(
    pendingConfiguration: PendingConfigurationLike | undefined,
    players: Array<{ slotIndex: number }>
): number {
    if (!pendingConfiguration?.playerSlots) return -1;

    const openSlots = pendingConfiguration.playerSlots
        .filter(slot => slot.type === 'Open')
        .sort((a, b) => a.slotIndex - b.slotIndex);

    const available = openSlots.find(slot => !players.some(player => player.slotIndex === slot.slotIndex));

    return available?.slotIndex ?? -1;
}

/**
 * Seat for a player joining a pending game: an Open seat reserved for their name (a returning
 * rematch player keeps their seat), otherwise the first Open seat. -1 when full.
 */
export function findJoinSlotForPlayer(
    pendingConfiguration: PendingConfigurationLike | undefined,
    players: Array<{ slotIndex: number }>,
    playerName: string
): number {
    const name = playerName.trim().toLowerCase();
    const reserved = pendingConfiguration?.playerSlots?.find(
        slot =>
            slot.type === 'Open' &&
            slot.reservedFor?.trim().toLowerCase() === name &&
            !players.some(player => player.slotIndex === slot.slotIndex)
    );
    if (reserved) return reserved.slotIndex;
    return findFirstOpenConfiguredSlot(pendingConfiguration, players);
}

export function findFirstUnclaimedStudentSlot(game: {
    players: Array<{ slotIndex: number }>;
    playerRoles: Record<string, string>;
    slotClaims?: Record<string, string>;
}): number {
    const studentSlots = Object.entries(game.playerRoles)
        .filter(([, role]) => role === 'student')
        .map(([slot]) => Number(slot))
        .sort((a, b) => a - b);

    return studentSlots.find(slot => !game.slotClaims?.[String(slot)]) ?? -1;
}

type ArenaSeat = { slotIndex: number; isAI?: boolean };

/** A replacement in a lower seat must not displace a transferred host. */
export function getHostSlotIndex(players: ArenaSeat[], hostSlotIndex?: number): number | null {
    if (hostSlotIndex !== undefined && players.some(p => !p.isAI && p.slotIndex === hostSlotIndex)) {
        return hostSlotIndex;
    }
    const humans = players.filter(p => !p.isAI).sort((a, b) => a.slotIndex - b.slotIndex);
    return humans[0]?.slotIndex ?? null;
}

export function isArenaHost(
    game: { players: ArenaSeat[]; pendingConfiguration?: PendingConfigurationLike } | null,
    slotIndex: number | null
): boolean {
    return (
        game !== null &&
        slotIndex !== null &&
        getHostSlotIndex(game.players, game.pendingConfiguration?.hostSlotIndex) === slotIndex
    );
}

/** Mutate the pending record once so the seat, rematch arrival and host change save together. */
export function releaseArenaSeat(
    game: {
        status: string;
        players: ArenaSeat[];
        pendingConfiguration?: PendingConfigurationLike;
        rematchArrivedSlots?: number[];
    },
    slotIndex: number
): boolean {
    const config = game.pendingConfiguration;
    if (game.status !== 'PENDING' || !config) return false;
    const slot = config.playerSlots?.find(s => s.slotIndex === slotIndex);
    const playerIndex = game.players.findIndex(p => !p.isAI && p.slotIndex === slotIndex);
    if (slot?.type !== 'Set' || playerIndex < 0) return false;

    slot.type = 'Open';
    delete slot.name;
    delete slot.reservedFor;
    game.players.splice(playerIndex, 1);
    if (game.rematchArrivedSlots) {
        game.rematchArrivedSlots = game.rematchArrivedSlots.filter(index => index !== slotIndex);
    }
    const host = getHostSlotIndex(game.players, config.hostSlotIndex);
    if (host === null) delete config.hostSlotIndex;
    else config.hostSlotIndex = host;
    return true;
}
