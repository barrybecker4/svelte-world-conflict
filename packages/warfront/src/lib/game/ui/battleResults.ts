import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { MatchMode, Player, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { playerOnWinningTeam } from '#lib/game/teams/teams.js';

/** Winning team first, then by units killed descending. */
export function compareResultsPlayers(
    a: Player,
    b: Player,
    winnerTeamId: number | undefined,
    winnerId: number | undefined
): number {
    if (winnerTeamId !== undefined) {
        const aWin = playerOnWinningTeam(a, winnerTeamId);
        const bWin = playerOnWinningTeam(b, winnerTeamId);
        if (aWin !== bWin) return aWin ? -1 : 1;
    } else if (winnerId !== undefined) {
        if (a.slotIndex === winnerId) return -1;
        if (b.slotIndex === winnerId) return 1;
    }
    return b.unitsKilled - a.unitsKilled;
}

export function sortedResultsPlayers(state: WarfrontState): Player[] {
    const players = [...state.players];
    if (state.gameplaySettings.matchMode === 'ffa') {
        return players.sort((a, b) => {
            const aPlace = a.finishPlace ?? Number.MAX_SAFE_INTEGER;
            const bPlace = b.finishPlace ?? Number.MAX_SAFE_INTEGER;
            if (aPlace !== bPlace) return aPlace - bPlace;
            return a.slotIndex - b.slotIndex;
        });
    }
    return players.sort((a, b) => compareResultsPlayers(a, b, state.winnerTeamId, state.winnerId));
}

/** 1st, 2nd, 3rd, 4th; 11th, 12th, and 13th stay "th". */
export function ordinal(place: number): string {
    const teen = place % 100;
    if (teen >= 11 && teen <= 13) return `${place}th`;
    switch (place % 10) {
        case 1:
            return `${place}st`;
        case 2:
            return `${place}nd`;
        case 3:
            return `${place}rd`;
        default:
            return `${place}th`;
    }
}

/** Result column: FFA ordinal, or Winner / Eliminated for team matches. */
export function playerResultLabel(player: Player, state: WarfrontState): string {
    if (state.gameplaySettings.matchMode === 'ffa') {
        return player.finishPlace === undefined ? '—' : ordinal(player.finishPlace);
    }
    const isWinner =
        playerOnWinningTeam(player, state.winnerTeamId) ||
        (state.winnerTeamId === undefined && state.winnerId === player.slotIndex);
    if (isWinner) return 'Winner';
    if (player.eliminated) return 'Eliminated';
    return '—';
}

/** Format match clock from tick count (includes brief countdown). */
export function formatMatchDuration(tick: number): string {
    const totalSec = Math.max(0, Math.floor(tick / WARFRONT_CONSTANTS.TICK_RATE_HZ));
    const hours = Math.floor(totalSec / 3600);
    const minutes = Math.floor((totalSec % 3600) / 60);
    const seconds = totalSec % 60;
    if (hours > 0) {
        return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** Result overlay title for the local player (or spectator). */
export function resultHeadline(
    localSlotIndex: number | null,
    localWon: boolean,
    endReason?: WarfrontState['endReason'],
    finish?: { matchMode?: MatchMode; finishPlace?: number }
): string {
    if (endReason === 'idle_timeout') return 'Game ended — players were idle';
    if (localSlotIndex === null) return 'Battle over';
    if (localWon) return 'Victory';
    if (finish?.matchMode === 'ffa' && finish.finishPlace !== undefined) {
        return `${ordinal(finish.finishPlace)} place`;
    }
    return 'Defeat';
}

export function localPlayerWon(
    state: WarfrontState,
    localSlotIndex: number | null
): boolean {
    if (localSlotIndex === null) return false;
    const me = state.players.find(p => p.slotIndex === localSlotIndex);
    if (!me) return false;
    if (state.winnerTeamId !== undefined) {
        return playerOnWinningTeam(me, state.winnerTeamId);
    }
    return state.winnerId === localSlotIndex;
}
