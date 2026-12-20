export type Seat = 0 | 1;

export interface Cell {
    r: number;
    c: number;
}

export type WallOrientation = 'vertical' | 'horizontal';

export interface Wall {
    orientation: WallOrientation;
    r: number;
    c: number;
    /** Seat that placed this wall; omitted in older saved games. */
    placedBy?: Seat;
}

export interface FullMove {
    from: Cell;
    to: Cell;
    wall: Wall | null;
}

export type Phase = 'pawn' | 'wall' | 'done';

export interface BarricadeState {
    pawns: [Cell, Cell][];
    /** east[r][c] blocks the edge between (r, c) and (r, c + 1). 14 × 10. */
    east: boolean[][];
    /** south[r][c] blocks the edge between (r, c) and (r + 1, c). 13 × 11. */
    south: boolean[][];
    walls: Wall[];
    currentPlayer: Seat;
    phase: Phase;
    winner: Seat | null;
}

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI: boolean;
    aiDifficulty?: AiDifficulty;
    userId?: string;
}

export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: GameStatus;
    players: Player[];
    barricade: BarricadeState;
    createdAt: number;
    lastMoveAt: number;
    lastUpdateAt: number;
    currentPlayerSlot: number;
    hostSlotIndex?: 0 | 1;
    /** Seconds allowed per full turn (pawn + wall). Omitted in older saved games. */
    turnSeconds?: number;
    /** Wall-clock end of the current human turn; null when AI is on the clock or game is idle. */
    turnEndsAt?: number | null;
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

export type WallIssue = 'bounds' | 'overlap' | 'cross' | 'paths';
