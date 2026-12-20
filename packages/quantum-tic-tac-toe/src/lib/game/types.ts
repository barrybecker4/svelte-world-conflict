export type PlayerMark = 'X' | 'O';

export interface ClassicalMark {
    player: PlayerMark;
    moveId: number;
}

export interface SpookyMark {
    player: PlayerMark;
    moveId: number;
}

export interface CellState {
    classical: ClassicalMark | null;
    spooky: SpookyMark[];
}

export type GamePhase = 'playing' | 'collapse_choice' | 'completed';

export interface CollapseOptionPreview {
    index: 0 | 1;
    cellsAfter: CellState[];
    summaryLine: string;
}

export interface QuantumOutcomeDetail {
    kind: 'single' | 'dual' | 'draw';
    lines: Array<{
        playerSlot: 0 | 1;
        cells: [number, number, number];
        maxMoveId: number;
        playerMark: PlayerMark;
    }>;
    points: [number, number];
    explanation: string;
}

export interface QuantumTTTState {
    gameId: string;
    cells: CellState[];
    nextMoveId: number;
    currentPlayer: 0 | 1;
    phase: GamePhase;
    chooserSlot?: 0 | 1;
    cycleCreatorSlot?: 0 | 1;
    triggerMoveId?: number;
    /** Move ids in the pending collapse loop (detour cycle or forced two-cell parallel). */
    collapsePendingCycleMoveIds?: number[];
    collapseOptions?: CollapseOptionPreview[];
    winner: null | 0 | 1 | 'draw';
    outcomeDetail: QuantumOutcomeDetail | null;
}

export type AiDifficulty = 'easy' | 'medium' | 'hard' | 'very_hard';

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI: boolean;
    aiDifficulty?: AiDifficulty;
    userId?: string;
}

export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export type GameEndReason = 'RESIGNATION';

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: GameStatus;
    players: Player[];
    quantumState: QuantumTTTState;
    createdAt: number;
    lastMoveAt: number;
    /** Optimistic-concurrency version for lobby join / pending saves. */
    lastUpdateAt: number;
    currentPlayerSlot: number;
    /** Slot index of the player who created the game (for lobby / UI). */
    hostSlotIndex?: 0 | 1;
    /** Set when the game ended by resignation (opponent wins). */
    endReason?: GameEndReason;
    /** Sibling game created for rematch; set on the completed source game. */
    rematchGameId?: string;
    /**
     * Seated slots that have entered a rematch lobby.
     * When every named human seat has arrived, the rematch auto-starts.
     */
    rematchArrivedSlots?: number[];
}

export interface OpenGameInfo {
    gameId: string;
    roomCode?: string;
    status: string;
    createdAt: number;
    playerCount: number;
    maxPlayers: number;
    players?: Player[];
    hostSlotIndex?: 0 | 1;
}

export interface OpenGamesList {
    games: OpenGameInfo[];
    lastUpdated: number;
}
