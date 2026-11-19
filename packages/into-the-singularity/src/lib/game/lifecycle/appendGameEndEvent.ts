/**
 * Appends a game_end event to the state's event log when the game has just been marked COMPLETED.
 * Call this immediately after applyGameEndChecks returns true so the event is saved with the state.
 */

import type { GameRecord, GameState } from '#lib/game/types.js';
import { appendEvent } from '#lib/game/utils/eventLogUtils.js';
import { getGameEndReasonText } from '#lib/game/gameEndReasons.js';
import { getWinnerCompanyName } from './getWinnerCompanyName';
import { v4 as uuidv4 } from 'uuid';

export function appendGameEndEvent(state: GameState, gameRecord: GameRecord): void {
    if (gameRecord.status !== 'COMPLETED') return;

    const reasonText = getGameEndReasonText(gameRecord.endReason);
    const winnerName = getWinnerCompanyName({ ...gameRecord, gameState: state });

    let description: string;
    if (gameRecord.endReason === 'humanity_wipeout') {
        description = 'Humanity was wiped out; no winner. ' + reasonText;
    } else if (gameRecord.endReason === 'all_humans_out') {
        description = 'All human players went bankrupt or left. Game over. ' + reasonText;
    } else if (gameRecord.endReason === 'tie') {
        description = 'All companies went bankrupt. ' + reasonText;
    } else if (winnerName) {
        description = `${winnerName} won. ${reasonText}`;
    } else {
        description = 'Game ended. ' + reasonText;
    }

    if (!state.eventLog) state.eventLog = [];
    if (state.eventLog.some(e => e.type === 'game_end')) return;

    appendEvent(state, {
        id: uuidv4(),
        type: 'game_end',
        timestamp: new Date(state.currentDate),
        title: 'Game ended',
        description,
        severity: 3,
        isGood: false,
        data: {
            endReason: gameRecord.endReason,
            winnerCompanyId: gameRecord.winnerCompanyId,
            winnerCompanyName: winnerName ?? undefined
        }
    });
}
