import { seatRoleLabel } from '#lib/game/playerSlots.js';
import type { GameOptions, GameRecord, Player } from '#lib/game/types.js';

export type WaitingSlotType = 'Set' | 'AI' | 'Open' | 'Human';

export type CodeCrackerWaitingGame = {
    status: string;
    hostSlotIndex: number;
    masterSlotIndex: number;
    rematchArrivedSlots?: number[];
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
        players: game.players
            .filter(player => player.name.trim().length > 0)
            .map(player => ({ slotIndex: player.slotIndex, name: player.name })),
        pendingConfiguration: {
            playerSlots,
            settings: game.codeCracker.options
        }
    };
}

/** Rules and timing shown in the waiting room so players can confirm settings before start. */
export function waitingRoomSettingsText(options: GameOptions | null | undefined): string {
    if (!options) return 'Default rules';
    const scoring = options.scoringMode === 'easy' ? 'easy scoring' : 'traditional scoring';
    return [
        `${options.positions} pegs`,
        `${options.numColors} colors`,
        scoring,
        `${options.maxGuesses} guesses`,
        `auto-score after ${options.autoScoreSeconds}s`,
        `AI think delay ${options.aiThinkDelaySeconds}s`
    ].join(' · ');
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
