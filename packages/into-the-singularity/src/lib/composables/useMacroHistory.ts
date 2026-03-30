export type { MacroHistoryFetchResult } from '$lib/composables/macro-history/useMacroHistory';
export {
    getChartMacroHistory,
    getChartCurrentDate,
    shouldStoreFetchedMacroHistory,
    getRefreshIntervalMs,
    fetchMacroHistory
} from '$lib/composables/macro-history/useMacroHistory';
export {
    useMacroHistoryPageSync,
    hydrateGameStateFromApi,
    type MacroHistorySyncEnv,
    type UpdateGameStateFn
} from '$lib/composables/macro-history/macroHistoryPageSync';
