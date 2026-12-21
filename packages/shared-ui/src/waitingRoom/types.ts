import type { WebSocketConfig } from 'multiplayer-framework/shared';
import type { JoinMode } from '../lobby/types';
import type { BaseSlotInfo } from '../utils/slotUtils';

/** Structural minimum for a PENDING Game at the Waiting Room Shell seam. */
export type PendingGameLike = {
    status: string;
    players?: Array<{ slotIndex: number; name?: string | null; isAI?: boolean }>;
    hostSlotIndex?: number;
    pendingConfiguration?: {
        hostSlotIndex?: number;
        playerSlots?: Array<{
            slotIndex: number;
            type: string;
            name?: string;
            defaultName?: string;
            /** Rematch: prior seat holder still deciding whether to rejoin. */
            reservedFor?: string;
        }>;
        settings?: unknown;
    };
    /** Present on rematch lobbies — WaitingRoomShell shows rematch waiting copy. */
    rematchArrivedSlots?: number[];
    /** Short party room code shown with QR / share invite. */
    roomCode?: string;
};

export type WaitingRoomCreatorRecord = {
    playerId: string;
    playerSlotIndex: number;
    playerName: string;
    isCreator: boolean;
    claimId?: string;
};

export interface WaitingRoomSeatStorage {
    loadGameCreator(gameId: string): WaitingRoomCreatorRecord | null;
    saveGameCreator(gameId: string, record: WaitingRoomCreatorRecord): void;
    clearGameCreator(): void;
    loadPlayerName(): string | null;
    savePlayerName(name: string): void;
}

export type JoinGameResult = {
    success?: boolean;
    player?: { slotIndex: number; name: string };
    gameStarted?: boolean;
    error?: string;
};

export interface WaitingRoomGamePort<TPending extends PendingGameLike> {
    getGame(gameId: string): Promise<{ status: string } & TPending>;
    joinGame(gameId: string, name: string, slotIndex?: number): Promise<JoinGameResult>;
    startGame(gameId: string): Promise<void>;
    leaveGame(gameId: string, slotIndex: number): Promise<void>;
    /** When set, seated players may switch to another open seat. */
    moveSeat?(gameId: string, fromSlotIndex: number, toSlotIndex: number): Promise<void>;
}

export type WaitingRoomSlotContext = {
    currentPlayerId: number | null;
    currentPlayerName: string | null;
};

/** Slot display for PlayerSlotCard (color required). Distinct from getWaitingRoomSlotInfo's union. */
export type ShellPlayerSlotInfo = BaseSlotInfo & { color: string };

export type WaitingRoomSlotBuilder<TPending extends PendingGameLike> = (
    game: TPending | null,
    slotIndex: number,
    ctx: WaitingRoomSlotContext
) => ShellPlayerSlotInfo;

export type WaitingRoomSettingsLine<TPending extends PendingGameLike> = (game: TPending | null) => {
    prefix: string;
    text: string;
};

export type WaitingRoomCopy = {
    loadingText: string;
    joinTitle: string;
    namePlaceholder: string;
    startLabel: string;
    startAnywayLabel: string;
    startAnywayHint: string;
    /** When set, Start Anyway asks for confirmation with this message before filling open seats. */
    startAnywayConfirm?: string;
    leaveLabel: string;
    /** Shown under the invite link when the server starts the match as soon as every seat is filled. */
    autoStartHint?: string;
    /** Non-hosts when the roster is full (or ready) and only the host can begin. */
    waitingForHostText?: string;
    /** Share sheet title for invite / QR. */
    inviteShareTitle?: string;
};

/** Game Adapter at the Waiting Room Shell Seam. */
export interface WaitingRoomAdapter<TPending extends PendingGameLike> {
    maxPlayers: number;
    wsConfig: WebSocketConfig;
    storage: WaitingRoomSeatStorage;
    game: WaitingRoomGamePort<TPending>;
    buildSlotInfo: WaitingRoomSlotBuilder<TPending>;
    settingsLine: WaitingRoomSettingsLine<TPending>;
    copy: WaitingRoomCopy;
    /** Per-slot header. Defaults to "Player {n}" in the shell. */
    slotLabel?: (slotIndex: number, game: TPending | null) => string;
    /** Default true — Host can start with open slots (AI fill). */
    hostCanStartWithOpenSlots?: boolean;
    /** When true, early start keeps the current humans and does not fill AI seats. */
    startWithCurrentPlayers?: boolean;
    /**
     * Whether this viewer may start the game. Default: the stored creator flag. Should mirror the
     * server's start permission (e.g. any seated human may start a rematch early).
     */
    canStartGame?: (game: TPending | null, currentPlayerId: number | null) => boolean;
    /**
     * `single`: visitor clicks Join game (first open seat).
     * `slots`: visitor clicks an open seat to join that seat.
     * A remembered name prefills; a seat is never claimed on arrival.
     */
    joinMode?: JoinMode;
    /** Rematch lobbies: game-specific waiting copy (e.g. who must rejoin). Defaults to REMATCH_WAITING_TEXT. */
    rematchWaitingText?: (game: TPending) => string;
}
