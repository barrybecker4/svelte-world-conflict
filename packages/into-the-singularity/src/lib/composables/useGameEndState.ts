export type { GameFetchData } from '#lib/composables/gameEndStateFetch.js';
export { startGameEndPoll } from '#lib/composables/gameEndStateFetch.js';
export {
    GAME_END_REASON_LABELS,
    getGameEndReasonText,
    formatGameEndDate
} from '#lib/composables/game-end/gameEndFormatters.js';
export type { GameEndStateSetters } from '#lib/composables/game-end/gameEndSelectors.js';
export {
    computeWeWonLastStanding,
    computeWeWon,
    computeShowLeaveActions,
    computeShowBankruptcyButton,
    updateGameEndFromRecord
} from '#lib/composables/game-end/gameEndSelectors.js';
