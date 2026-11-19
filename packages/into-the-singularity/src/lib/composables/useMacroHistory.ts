export type { MacroHistoryFetchResult } from '#lib/composables/macro-history/useMacroHistory.js';
export {
    getChartMacroHistory,
    getChartCurrentDate,
    shouldStoreFetchedMacroHistory,
    getRefreshIntervalMs,
    fetchMacroHistory
} from '#lib/composables/macro-history/useMacroHistory.js';
export {
    useMacroHistoryPageSync,
    hydrateGameStateFromApi,
    type MacroHistorySyncEnv,
    type UpdateGameStateFn
} from '#lib/composables/macro-history/macroHistoryPageSync.js';
