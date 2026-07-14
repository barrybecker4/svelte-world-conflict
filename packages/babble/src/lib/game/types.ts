import type { PlayMode, Premium } from './constants';

export type GameStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export interface Player {
    slotIndex: number;
    name: string;
    color: string;
    isAI?: boolean;
}

/** Tile in bag or rack. Blank has letter ' '. */
export interface Tile {
    id: string;
    letter: string;
}

/** Draft placement waiting to be submitted. */
export interface DraftCell {
    tile: Tile;
    blankAs?: string;
}

/** Committed board cell. */
export interface BoardCell {
    letter: string | null;
    isBlank: boolean;
    tileId: string | null;
}

/** One newly placed tile in a move. */
export interface PlacementTile {
    row: number;
    col: number;
    tileId: string;
    /** Required when placing a blank; ignored otherwise. */
    blankAs?: string;
}

export interface PlayedWord {
    word: string;
    score: number;
}

export interface MoveRecord {
    slotIndex: number;
    kind: 'place' | 'pass' | 'exchange';
    words?: PlayedWord[];
    score?: number;
    at: number;
}

export interface BabbleGameState {
    playMode: PlayMode;
    hintsEnabled: boolean;
    /** null = unlimited; turn mode only */
    turnSeconds: number | null;
    board: BoardCell[][];
    premiums: Premium[][];
    bag: Tile[];
    racks: Record<string, Tile[]>;
    scores: Record<string, number>;
    currentPlayerSlot: number;
    /** Epoch ms when current turn expires; null if unlimited / async */
    turnEndsAt: number | null;
    consecutivePasses: number;
    /** Async: slot indexes that passed since last successful place */
    passedSinceLastPlay: number[];
    moveHistory: MoveRecord[];
    winners: number[] | null;
}

export interface GameRecord {
    gameId: string;
    status: GameStatus;
    hostSlotIndex: number;
    maxPlayers: number;
    players: Player[];
    babble: BabbleGameState;
    createdAt: number;
    lastUpdateAt: number;
    activity?: { at: number; message: string }[];
}

export interface OpenGameInfo {
    gameId: string;
    status: GameStatus;
    createdAt: number;
    playerCount: number;
    maxPlayers: number;
    playMode?: PlayMode;
    hintsEnabled?: boolean;
    turnSeconds?: number | null;
    players?: Player[];
}

export interface OpenGamesList {
    games: OpenGameInfo[];
    lastUpdated: number;
}
