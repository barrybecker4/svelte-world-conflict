/**
 * Game end condition checks (last player standing, end year, tie, etc.)
 */

import type { GameRecord, GameState } from '#lib/game/types.js';
import { isEndYearOption } from '#lib/game/constants/index.js';
import { enforceBitcoinStandardSanity } from '#lib/game/simulation/bitcoinStandardSanity.js';
import {
    getCurrentGameYear,
    areAllCompaniesBankrupt,
    getWinnerByNetWorth,
    getSingleNonBankruptCompanyId,
    toCompanyList
} from './gameEndWinners';

export {
    getCurrentGameYear,
    areAllCompaniesBankrupt,
    getWinnerByNetWorth,
    getSingleNonBankruptCompanyId,
    toCompanyList
} from './gameEndWinners';

function markCompletedWithWinner(
    gameRecord: GameRecord,
    endReason: NonNullable<GameRecord['endReason']>,
    winnerCompanyId?: string
): void {
    gameRecord.status = 'COMPLETED';
    gameRecord.completedAt = Date.now();
    gameRecord.endReason = endReason;
    if (winnerCompanyId != null) {
        gameRecord.winnerCompanyId = winnerCompanyId;
    }
}

function markCompletedNoWinner(gameRecord: GameRecord, endReason: NonNullable<GameRecord['endReason']>): void {
    gameRecord.status = 'COMPLETED';
    gameRecord.completedAt = Date.now();
    gameRecord.endReason = endReason;
    delete gameRecord.winnerCompanyId;
}

/**
 * True when there is at least one human player and none of them have a non-bankrupt company.
 * Used to end the game when the last human goes bankrupt (so we don't keep ticking for AIs only).
 */
function isAllHumansOut(gameRecord: GameRecord, currentState: GameState): boolean {
    const humanPlayerIds = new Set(gameRecord.players.filter(p => !p.isAI).map(p => p.playerId));
    if (humanPlayerIds.size === 0) return false;
    const list = toCompanyList(currentState.companies);
    const hasActiveHuman = list.some(c => c && c.status === 'active' && c.founderId && humanPlayerIds.has(c.founderId));
    return !hasActiveHuman;
}

/**
 * Apply game completion checks to gameRecord based on current state.
 * Mutates gameRecord when a completion condition is met.
 * Returns true if status changed to COMPLETED.
 */
const EXTINCTION_EVENT_IDS = ['nuclear_war_extinction', 'humanity_wipeout'];

export function applyGameEndChecks(gameRecord: GameRecord, currentState: GameState): boolean {
    if (gameRecord.status !== 'ACTIVE') return false;

    enforceBitcoinStandardSanity(currentState);

    if (currentState.macro?.extinctionReached) {
        markCompletedNoWinner(gameRecord, 'humanity_wipeout');
        return true;
    }
    const occurred = currentState.macro?.occurredEventIds ?? [];
    if (EXTINCTION_EVENT_IDS.some(id => occurred.includes(id))) {
        markCompletedNoWinner(gameRecord, 'humanity_wipeout');
        return true;
    }

    if (currentState.macro?.singularityReached) {
        const result = getWinnerByNetWorth(currentState.companies);
        const winnerId = 'winnerCompanyId' in result ? result.winnerCompanyId : undefined;
        markCompletedWithWinner(gameRecord, 'singularity', winnerId);
        return true;
    }

    if (areAllCompaniesBankrupt(currentState.companies)) {
        markCompletedWithWinner(gameRecord, 'tie');
        return true;
    }

    if (isAllHumansOut(gameRecord, currentState)) {
        markCompletedNoWinner(gameRecord, 'all_humans_out');
        return true;
    }

    const endCondition = currentState.config?.endCondition;
    const endYearConfig =
        endCondition?.type === 'endYear' && typeof endCondition.year === 'number' ? endCondition.year : null;
    const isAllowedEndYear = endYearConfig !== null && isEndYearOption(endYearConfig);

    if (isAllowedEndYear) {
        const gameYear = getCurrentGameYear(currentState);
        if (gameYear >= endYearConfig) {
            const result = getWinnerByNetWorth(currentState.companies);
            const winnerId = 'winnerCompanyId' in result ? result.winnerCompanyId : undefined;
            markCompletedWithWinner(gameRecord, 'end_year', winnerId);
            return true;
        }
    }

    const endYear = isAllowedEndYear ? endYearConfig : null;
    const gameYear = getCurrentGameYear(currentState);
    if (endYear != null && gameYear < endYear) return false;

    const winnerCompanyId = getSingleNonBankruptCompanyId(currentState.companies);
    if (winnerCompanyId !== null) {
        markCompletedWithWinner(gameRecord, 'last_standing', winnerCompanyId);
        return true;
    }

    return false;
}
