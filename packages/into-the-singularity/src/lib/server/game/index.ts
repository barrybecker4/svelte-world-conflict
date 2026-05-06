export { GameLoop, type GameLoopBroadcastState } from './loop/GameLoop';
export type { GameRoomEnv, GameRoomDependencies, GameRoomLoopState } from './room/GameRoom';
export { GameRoom } from './room/GameRoom';
export {
    startGameLoop,
    stopGameLoop,
    processGameTick,
    processAllTicks,
    getGameState,
    isGameLoopRunning,
    refreshGameLoopCacheAfterExternalSave
} from './loop/GameLoopService';
export { saveGameWithVersionRetry } from './room/gameRoomPersistence';
export {
    applyGameEndChecks,
    getCurrentGameYear,
    areAllCompaniesBankrupt,
    getWinnerByNetWorth,
    getSingleNonBankruptCompanyId,
    toCompanyList
} from './lifecycle/gameEndChecks';
export { appendGameEndEvent } from './lifecycle/appendGameEndEvent';
export { getWinnerCompanyName } from './lifecycle/getWinnerCompanyName';
export { processTimeControl } from './loop/TimeControlProcessor';
export { processDaysWithEndYearCheck } from './loop/timeControlUtils';
export { updateCompany, type UpdateCompanyOptions } from './loop/CompanyUpdater';
export { determineBankruptcyCause } from './lifecycle/companyBankruptcyCause';
export {
    processWeeklyUpdates,
    processOneCompanyWeekly,
    getWeeklyBrandDecay,
    getWeeklyQualityDecay
} from './weekly/WeeklyUpdateProcessor';
export {
    processWorkforceChanges,
    computeAndSetHumanLaborScarcity,
    distributeAITiers,
    type AITierCounts
} from './weekly/WorkforceProcessor';
export { generatePeriodicEvents } from './loop/EventGenerator';
export { recordSnapshot, ensureMacroHistoryHasEntry, updateLastSnapshotAfterEvents } from './macro/MacroHistoryManager';
export { logIfMemoryPressure } from './loop/memoryPressureLogger';
export { createPlayersFromSlots, createGameStateIfActive, createGameRecord } from './lifecycle/newGameHelpers';
export {
    convertSlotsToActive,
    fillUnfilledOpenSlotsWithEasyAi,
    ensurePlayerSetups,
    shouldAutoStartGame,
    initializeGameForStart,
    validateStartRequest,
    prepareActiveSlots
} from './lifecycle/gameStartHelpers';
export {
    mergeMacroHistoryIfLonger,
    reloadAndMergeGameStateAfterConflict,
    type ActiveLoopEntry
} from './loop/gameLoopMerge';
