export {
    isEventFromThisGame,
    activeEventFromLogEntry,
    resolveWorldEventDescription,
    appendWorldEventDialogsFromLog,
    appendBlackSwanFallbackFromLog,
    appendSingularityFallbackFromLog
} from './eventLog';

export type {
    BlackSwanStateRef,
    BlackSwanResultMutable,
    MacroForWorldEvent
} from './eventLog';
