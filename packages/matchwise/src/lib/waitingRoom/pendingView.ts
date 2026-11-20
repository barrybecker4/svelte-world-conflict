import type { GameRecord, MatchwiseSettings } from '#lib/game/types.js';
import { normalizeSettings } from '#lib/game/gameOptions.js';

export type WaitingSlotType = 'Set' | 'Open' | 'Human';

export type MatchwiseWaitingGame = {
    status: string;
    hostSlotIndex: number;
    rematchArrivedSlots?: number[];
    players: Array<{ slotIndex: number; name: string }>;
    pendingConfiguration: {
        playerSlots: Array<{ slotIndex: number; type: WaitingSlotType; name?: string }>;
        settings: MatchwiseSettings;
    };
};

/** Shape a Matchwise record the way WaitingRoomShell counts seats. */
export function toWaitingRoomPending(game: GameRecord): MatchwiseWaitingGame {
    const playerSlots = game.players.map(player => {
        const name = player.name.trim();
        if (!name) return { slotIndex: player.slotIndex, type: 'Open' as const };
        const type: WaitingSlotType = player.slotIndex === game.hostSlotIndex ? 'Set' : 'Human';
        return { slotIndex: player.slotIndex, type, name: player.name };
    });

    return {
        status: game.status,
        hostSlotIndex: game.hostSlotIndex,
        ...(game.rematchArrivedSlots !== undefined ? { rematchArrivedSlots: game.rematchArrivedSlots } : {}),
        players: game.players
            .filter(player => player.name.trim().length > 0)
            .map(player => ({ slotIndex: player.slotIndex, name: player.name })),
        pendingConfiguration: {
            playerSlots,
            settings: normalizeSettings(game.matchwise.settings)
        }
    };
}

const HINT_LABELS: Record<MatchwiseSettings['hintLevel'], string> = {
    off: 'hints off',
    pulse: 'pulse hints',
    nudge: 'nudge hints',
    partial: 'partial hints',
    reveal: 'reveal hints'
};

function endConditionLabel(settings: MatchwiseSettings): string {
    if (settings.endCondition === 'timed') {
        return `${Math.round((settings.timedSeconds ?? 300) / 60)} min timed round`;
    }
    if (settings.endCondition === 'firstToN') {
        return `first to ${settings.firstToN ?? 5} matches`;
    }
    return 'classic (deck empty)';
}

export function matchwiseSettingsSummary(game: MatchwiseWaitingGame | null): string {
    const settings = game?.pendingConfiguration.settings;
    if (!settings) return 'Default rules';
    return `${endConditionLabel(settings)} · ${HINT_LABELS[settings.hintLevel]}`;
}

/** Drop a human back to an open seat without removing the roster slot. */
export function releaseNamedSeat(game: GameRecord, slotIndex: number, now: number): GameRecord | null {
    if (game.status !== 'PENDING') return null;
    const seat = game.players.find(player => player.slotIndex === slotIndex);
    if (!seat?.name.trim() || seat.isAI) return null;

    return {
        ...game,
        lastUpdateAt: now,
        players: game.players.map(player =>
            player.slotIndex === slotIndex
                ? { slotIndex: player.slotIndex, name: '', color: player.color, isAI: false }
                : player
        )
    };
}
