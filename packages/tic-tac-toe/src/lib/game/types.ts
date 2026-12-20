export type CellMark = 'X' | 'O' | '';

export interface TTTState {
    gameId: string;
    board: CellMark[];
    currentPlayer: 0 | 1;
    winner: null | 0 | 1 | 'draw';
}

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI: boolean;
    userId?: string | null;
}

export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    hostSlotIndex?: number;
    status: GameStatus;
    players: Player[];
    tttState: TTTState;
    createdAt: number;
    lastMoveAt: number;
    lastUpdateAt: number;
    currentPlayerSlot: number;
    /** Sibling game created for rematch; set on the completed source game. */
    rematchGameId?: string;
    /**
     * Seated slots that have entered a rematch lobby.
     * When every named human seat has arrived, the rematch auto-starts.
     */
    rematchArrivedSlots?: number[];
}

export interface OpenGameInfo {
    hostSlotIndex?: number;
    gameId: string;
    roomCode?: string;
    status: string;
    createdAt: number;
    playerCount: number;
    maxPlayers: number;
    players?: Player[];
}

export interface OpenGamesList {
    games: OpenGameInfo[];
    lastUpdated: number;
}
