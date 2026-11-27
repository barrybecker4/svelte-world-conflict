import { seatRoleLabel } from '#lib/game/playerSlots.js';
import type { GameOptions, GameRecord, Player } from '#lib/game/types.js';

export type WaitingSlotType = 'Set' | 'AI' | 'Open' | 'Human';

export type CodeCrackerWaitingGame = {
    status: string;
    hostSlotIndex: number;
    masterSlotIndex: number;
    rematchArrivedSlots?: number[];
    /** Rematch lobbies: name the absent Master's seat is held for. */
    masterReservedFor?: string;
    players: Array<{ slotIndex: number; name: string }>;
    pendingConfiguration: {
        playerSlots: Array<{ slotIndex: number; type: WaitingSlotType; name?: string }>;
        settings: GameOptions;
    };
};

export type SeatRecord = {
    playerId: string;
    playerSlotIndex: number;
    playerName: string;
    isCreator?: boolean;
};

function slotType(player: Player, hostSlotIndex: number): WaitingSlotType {
    if (!player.name.trim()) return 'Open';
    if (player.isAI) return 'AI';
    if (player.slotIndex === hostSlotIndex) return 'Set';
    return 'Human';
}

function masterReservation(game: GameRecord): { masterReservedFor?: string } {
    const slot = game.pendingConfiguration?.playerSlots.find(s => s.slotIndex === game.masterSlotIndex);
    return slot?.reservedFor ? { masterReservedFor: slot.reservedFor } : {};
}

/** Shape a Code Cracker record the way WaitingRoomShell counts seats. */
export function toWaitingRoomPending(game: GameRecord): CodeCrackerWaitingGame {
    const playerSlots = game.players.map(player => {
        const type = slotType(player, game.hostSlotIndex);
        return {
            slotIndex: player.slotIndex,
            type,
            ...(type === 'Open' ? {} : { name: player.name })
        };
    });

    return {
        status: game.status,
        hostSlotIndex: game.hostSlotIndex,
        masterSlotIndex: game.masterSlotIndex,
        ...(game.rematchArrivedSlots !== undefined
            ? { rematchArrivedSlots: game.rematchArrivedSlots }
            : {}),
        ...masterReservation(game),
        players: game.players
            .filter(player => player.name.trim().length > 0)
            .map(player => ({ slotIndex: player.slotIndex, name: player.name })),
        pendingConfiguration: {
            playerSlots,
            settings: game.codeCracker.options
        }
    };
}

/** Rematch lobby copy: a rematch cannot start until the Master is back, so say so and name them. */
export function codeCrackerRematchWaitingText(game: CodeCrackerWaitingGame): string {
    const masterSlot = game.pendingConfiguration.playerSlots.find(s => s.slotIndex === game.masterSlotIndex);
    const masterHere =
        masterSlot?.type === 'AI' || (game.rematchArrivedSlots ?? []).includes(game.masterSlotIndex);
    if (masterHere) {
        return 'Rematch starts automatically when every player is here. The host can also start early.';
    }
    const name = game.masterReservedFor;
    const who = name ? `${name} (the Master)` : 'the Master';
    return `Waiting for ${who} to rejoin. Their results screen shows that a rematch is waiting; it starts once they click Rematch and every player is here.`;
}

/** Rules and timing shown in the waiting room so players can confirm settings before start. */
export function waitingRoomSettingsText(options: GameOptions | null | undefined): string {
    if (!options) return 'Default rules';
    const scoring = options.scoringMode === 'easy' ? 'enhanced scoring' : 'traditional scoring';
    const parts = [
        `${options.positions} pegs`,
        `${options.numColors} colors`,
        scoring,
        `${options.maxGuesses} guesses`,
        `auto-score after ${options.autoScoreSeconds}s`,
        `AI think delay ${options.aiThinkDelaySeconds}s`
    ];
    if (options.consistencyCheck) parts.push('consistency check');
    return parts.join(' · ');
}

export function codeCrackerSlotLabel(
    slotIndex: number,
    game: { masterSlotIndex: number } | null
): string {
    return seatRoleLabel(slotIndex, game?.masterSlotIndex ?? 0);
}

/** Shared shell shows Start Anyway only when the stored seat is the host. */
export function creatorRecordWithHostFlag(
    record: SeatRecord | null,
    hostSlotIndex: number
): SeatRecord | null {
    if (!record || record.playerSlotIndex !== hostSlotIndex || record.isCreator === true) {
        return record;
    }
    return { ...record, isCreator: true };
}

/** Drop a human back to an open seat without removing the roster slot. */
export function releaseNamedSeat(
    game: GameRecord,
    slotIndex: number,
    now: number
): GameRecord | null {
    if (game.status !== 'PENDING') return null;
    const seat = game.players.find(player => player.slotIndex === slotIndex);
    if (!seat?.name.trim() || seat.isAI) return null;

    return {
        ...game,
        lastUpdateAt: now,
        players: game.players.map(player => {
            if (player.slotIndex !== slotIndex) return player;
            return {
                slotIndex: player.slotIndex,
                name: '',
                color: player.color,
                isAI: false,
                role: player.role
            };
        })
    };
}
