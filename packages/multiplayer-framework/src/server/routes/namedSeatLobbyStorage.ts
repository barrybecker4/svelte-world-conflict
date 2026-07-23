/**
 * Layered storage seams for named-seat lobby HTTP shells.
 * Join / Party Route Kit require NamedSeatLobbyStorage (loadLobbyGame + loadGame + saveGame).
 * Start / disconnect use GameRecordLoadSaveStorage (loadGame + saveGame).
 * GET uses GameRecordLoadStorage (loadGame only).
 */

export type GameRecordLoadStorage<TGame> = {
    loadGame(gameId: string): Promise<TGame | null>;
};

export type GameRecordLoadSaveStorage<TGame> = GameRecordLoadStorage<TGame> & {
    saveGame(game: TGame, expectedLastUpdateAt?: number): Promise<void>;
};

/** PENDING KV-prefer read + authoritative load/save for named-seat join and party kit. */
export type NamedSeatLobbyStorage<TGame> = GameRecordLoadSaveStorage<TGame> & {
    loadLobbyGame(gameId: string): Promise<TGame | null>;
};
