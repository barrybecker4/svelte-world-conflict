import type { DmPhase } from '#lib/client/dmPhase.js';
import type { GameRecord, TheaterRollBatch } from '@dnd/game-core/types';

export type GameUiPhase = 'loading' | 'waiting' | 'pickPlayer' | 'playing' | 'error';

export interface DmSessionHandlerContext {
    getPlayerSlot: () => number;
    getGame: () => GameRecord | null;
    getUiPhase: () => GameUiPhase;
    getDmPhase: () => DmPhase;
    getDmTurnStartedAt: () => number | null;
    setGame: (game: GameRecord | null) => void;
    setDmPhase: (phase: DmPhase) => void;
    setDmError: (message: string | null) => void;
    setStreamingText: (text: string) => void;
    appendStreamingText: (token: string) => void;
    setDmModel: (model: string) => void;
    setDmTurnStartedAt: (startedAt: number | null) => void;
    setBookkeepingError: (message: string | null) => void;
    setSessionWorkerWarning: (message: string | null) => void;
    setCastError: (message: string | null) => void;
    setSceneImageError: (message: string | null) => void;
    setGameOutcome: (outcome: 'success' | 'failure' | null) => void;
    getSessionConnected: () => boolean;
    setSessionConnected: (connected: boolean) => void;
    setSessionConnectError: (message: string | null) => void;
    applyGameState: (game: GameRecord, opts?: { resetDm?: boolean }) => void;
    resetDmUi: () => void;
    startDmWatchdog: () => void;
    stopDmWatchdog: () => void;
    cancelPostDmStateSync: () => void;
    schedulePostDmStateSync: () => void;
    rememberSceneImage: (url: string, threadId: string) => void;
    transitionWaitingHostToPlay: (game: GameRecord) => void;
    loadGame: (opts?: { silent?: boolean }) => Promise<void>;
    syncPollIfNeeded: () => void;
    onRollsResolved: (batch: TheaterRollBatch) => void;
    syncTheaterFromGame: (game: GameRecord) => void;
    resetLevelUpHpRoll: () => void;
    setLevelUpHpRollTotal: (total: number) => void;
    setLevelUpHpRolling: (rolling: boolean) => void;
    setLevelUpRejected: (message: string) => void;
}
