/**
 * Shared utilities for game slot management
 * Used by both Lobby and WaitingRoom components
 */

export { formatTimeAgo } from 'multiplayer-framework/shared';

export interface BaseSlotInfo {
    type: 'open' | 'creator' | 'taken' | 'ai' | 'disabled';
    name: string;
    canJoin?: boolean;
    color?: string;
    isCurrentPlayer?: boolean;
    /** Rematch reservation. Never inferred from a displayed name. */
    reservedFor?: string;
    isHost?: boolean;
}

export interface SlotInfoOptions {
    currentPlayerId?: number | null;
    /** When set, "You" matches this name instead of slot index alone. */
    currentPlayerName?: string | null;
    getPlayerColor?: (slotIndex: number) => string;
    maxPlayers?: number;
}

function isCurrentPlayer(slotIndex: number, slotPlayerName: string | undefined, options: SlotInfoOptions): boolean {
    const name = options.currentPlayerName?.trim();
    if (name && slotPlayerName?.trim()) {
        return name === slotPlayerName.trim();
    }
    return options.currentPlayerId != null && options.currentPlayerId === slotIndex;
}

/**
 * Gets slot info from a game object - shared logic used by both Lobby and WaitingRoom
 */
export function getSlotInfoFromGame(game: any, slotIndex: number, options: SlotInfoOptions = {}): BaseSlotInfo {
    const { currentPlayerId, getPlayerColor, maxPlayers = 4 } = options;

    if (game?.pendingConfiguration?.playerSlots) {
        const slots = game.pendingConfiguration.playerSlots;
        const slot = slots.find((s: { slotIndex?: number }) => s?.slotIndex === slotIndex) ?? slots[slotIndex];

        if (!slot || slot.type === 'Off' || slot.type === 'Disabled') {
            return {
                type: 'disabled',
                name: 'Disabled',
                canJoin: false,
                color: '#6b7280'
            };
        }

        if (slot.type === 'Set') {
            const player = game.players?.find((p: any) => p.slotIndex === slotIndex);
            const name = player?.name?.trim() || slot.name || slot.defaultName || '';
            return {
                type: 'creator',
                name,
                canJoin: false,
                color: player?.color || getPlayerColor?.(slotIndex) || '#3b82f6',
                isCurrentPlayer: isCurrentPlayer(slotIndex, name, options)
            };
        }

        if (slot.type === 'AI') {
            return {
                type: 'ai',
                name: slot.name || slot.defaultName,
                canJoin: false,
                color: '#8b5cf6'
            };
        }

        if (slot.type === 'Open') {
            const player = game.players?.find((p: any) => p.slotIndex === slotIndex);
            if (player) {
                return {
                    type: 'taken',
                    name: player.name,
                    canJoin: false,
                    color: getPlayerColor?.(slotIndex) || '#94a3b8',
                    isCurrentPlayer: isCurrentPlayer(slotIndex, player.name, options)
                };
            }
            // Rematch Open seats keep reservedFor so the roster shows who is still deciding.
            const reserved = typeof slot.reservedFor === 'string' ? slot.reservedFor.trim() : '';
            return {
                type: 'open',
                name: '',
                reservedFor: reserved || undefined,
                canJoin: true,
                color: getPlayerColor?.(slotIndex) || '#10b981'
            };
        }

        const player = game.players?.find((p: any) => p.slotIndex === slotIndex);
        if (player) {
            return {
                type: 'taken',
                name: player.name,
                canJoin: false,
                color: getPlayerColor?.(slotIndex) || '#94a3b8',
                isCurrentPlayer: isCurrentPlayer(slotIndex, player.name, options)
            };
        }
        if (slotIndex < maxPlayers) {
            return {
                type: 'open',
                name: '',
                canJoin: true,
                color: '#10b981'
            };
        }

        return {
            type: 'disabled',
            name: 'Disabled',
            canJoin: false,
            color: '#6b7280'
        };
    }

    // Fallback for games without pendingConfiguration
    const player = game?.players?.find((p: any) => p.slotIndex === slotIndex);
    if (player) {
        return {
            type: 'taken',
            name: player.name,
            canJoin: false,
            color: getPlayerColor?.(slotIndex) || '#94a3b8',
            isCurrentPlayer: isCurrentPlayer(slotIndex, player.name, options)
        };
    }
    return {
        type: 'open',
        name: '',
        canJoin: slotIndex < maxPlayers,
        color: '#10b981'
    };
}

/**
 * Determines if a slot is joinable in the lobby context
 */
export function isSlotJoinable(slotInfo: BaseSlotInfo): boolean {
    return slotInfo.type === 'open' && slotInfo.canJoin === true;
}

/**
 * Gets the appropriate button variant for a slot
 */
export function getSlotButtonVariant(slotInfo: BaseSlotInfo): string {
    switch (slotInfo.type) {
        case 'open':
            return 'success';
        case 'creator':
            return 'primary';
        case 'taken':
            return 'secondary';
        case 'ai':
            return 'ghost';
        case 'disabled':
            return 'ghost';
        default:
            return 'secondary';
    }
}

/**
 * Gets default player name for a slot
 */
export function getDefaultPlayerName(slotIndex: number): string {
    const defaultNames = ['Crimson', 'Azure', 'Emerald', 'Golden'];
    return defaultNames[slotIndex] || `Player${slotIndex + 1}`;
}

/**
 * Counts open slots in a game
 */
export function countOpenSlots(game: any): number {
    if (!game?.pendingConfiguration?.playerSlots) return 0;

    return game.pendingConfiguration.playerSlots.filter(
        (slot: { type?: string; slotIndex?: number } | null, index: number) => {
            if (!slot || slot.type !== 'Open') return false;
            const resolvedIndex = slot.slotIndex ?? index;
            return !game.players?.some((p: { slotIndex?: number }) => p.slotIndex === resolvedIndex);
        }
    ).length;
}

/**
 * Counts active players in a game (including AI and host)
 * This counts all non-Off slots that are occupied:
 * - Set slots (host) are always counted
 * - AI slots are always counted
 * - Human slots (seated joiners in Code Cracker / Matchwise-style views) are always counted
 * - Open slots are counted if filled by a human player
 */
export function countActivePlayers(game: any): number {
    const slots = game?.pendingConfiguration?.playerSlots || [];

    let count = 0;
    for (const slot of slots) {
        if (!slot || slot.type === 'Off') continue;

        if (slot.type === 'Set' || slot.type === 'AI' || slot.type === 'Human') {
            count++;
        } else if (slot.type === 'Open') {
            // Check if this open slot has been filled by a human player
            const hasPlayer = game?.players?.some((p: any) => p.slotIndex === slot.slotIndex);
            if (hasPlayer) count++;
        }
    }

    return count;
}

/**
 * Counts total active slots (non-Off slots)
 */
export function countTotalActiveSlots(game: any): number {
    return (
        game?.pendingConfiguration?.playerSlots?.filter((s: { type?: string } | null) => s && s.type !== 'Off')
            .length || 4
    );
}

/** Open-seat labels that are status copy, not a rematch reserved player name. */
const OPEN_SLOT_PLACEHOLDER_NAMES = new Set(['join', 'empty', 'claim seat', 'waiting']);

/** True when an open seat still shows a prior player who has not rejoined. */
export function isRematchReservedOpenName(name: string | undefined | null): boolean {
    const trimmed = name?.trim() ?? '';
    if (!trimmed) return false;
    return !OPEN_SLOT_PLACEHOLDER_NAMES.has(trimmed.toLowerCase());
}

/** Waiting-room slot cards show up to this many characters (CSS ellipsis covers narrower rows). */
export const SLOT_NAME_DISPLAY_MAX = 20;

export function formatSlotDisplayName(name: string | undefined | null, max = SLOT_NAME_DISPLAY_MAX): string {
    const trimmed = name?.trim() ?? '';
    return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max)}…`;
}
