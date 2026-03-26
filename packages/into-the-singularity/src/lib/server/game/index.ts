export { GameLoop, type GameLoopBroadcastState } from './GameLoop';
export type { GameRoomEnv, GameRoomDependencies, GameRoomLoopState } from './GameRoom';
export { GameRoom } from './GameRoom';
export {
    startGameLoop,
    stopGameLoop,
    processGameTick,
    processAllTicks,
    getGameState,
    isGameLoopRunning,
    refreshGameLoopCacheAfterExternalSave
} from './GameLoopService';
export { saveGameWithVersionRetry } from './gameRoomPersistence';
export {
    applyGameEndChecks,
    getCurrentGameYear,
    areAllCompaniesBankrupt,
    getWinnerByNetWorth,
    getSingleNonBankruptCompanyId,
    toCompanyList
} from './gameEndChecks';
export { appendGameEndEvent } from './appendGameEndEvent';
export { getWinnerCompanyName } from './getWinnerCompanyName';
export { processTimeControl } from './TimeControlProcessor';
export { processDaysWithEndYearCheck } from './timeControlUtils';
export { updateCompany, type UpdateCompanyOptions } from './CompanyUpdater';
export { determineBankruptcyCause } from './companyBankruptcyCause';
export {
    processWeeklyUpdates,
    processOneCompanyWeekly,
    getWeeklyBrandDecay,
    getWeeklyQualityDecay
} from './WeeklyUpdateProcessor';
export {
    processWorkforceChanges,
    computeAndSetHumanLaborScarcity,
    distributeAITiers,
    type AITierCounts
} from './WorkforceProcessor';
export { generatePeriodicEvents } from './EventGenerator';
export { recordSnapshot, updateAssetPrices, updateLastSnapshotAfterEvents } from './MacroHistoryManager';
export { logIfMemoryPressure } from './memoryPressureLogger';
export { createPlayersFromSlots, createGameStateIfActive, createGameRecord } from './newGameHelpers';
export {
    convertSlotsToActive,
    fillUnfilledOpenSlotsWithEasyAi,
    ensurePlayerSetups,
    shouldAutoStartGame,
    initializeGameForStart,
    validateStartRequest,
    prepareActiveSlots
} from './gameStartHelpers';
export { mergeMacroHistoryIfLonger, reloadAndMergeGameStateAfterConflict, type ActiveLoopEntry } from './gameLoopMerge';
