export type { GameFetchData } from '$lib/composables/gameEndStateFetch';
export { startGameEndPoll } from '$lib/composables/gameEndStateFetch';
export {
    GAME_END_REASON_LABELS,
    getGameEndReasonText,
    formatGameEndDate
} from '$lib/composables/game-end/gameEndFormatters';
export type { GameEndStateSetters } from '$lib/composables/game-end/gameEndSelectors';
export {
    computeWeWonLastStanding,
    computeWeWon,
    computeShowLeaveActions,
    computeShowBankruptcyButton,
    updateGameEndFromRecord
} from '$lib/composables/game-end/gameEndSelectors';
