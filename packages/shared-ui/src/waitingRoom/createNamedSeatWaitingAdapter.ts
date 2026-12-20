import type { ClientStorage, WebSocketConfig } from 'multiplayer-framework/shared';
import type { JoinMode } from '../lobby/types';
import { createPendingSlotInfoBuilder } from './createPendingSlotInfoBuilder';
import { toNamedSeatPending, type NamedSeatRecord } from './toNamedSeatPending';
import type {
    JoinGameResult,
    PendingGameLike,
    WaitingRoomAdapter,
    WaitingRoomCopy,
    WaitingRoomSettingsLine
} from './types';

export type NamedSeatWaitingGame<T extends NamedSeatRecord> = T & PendingGameLike;

export interface CreateNamedSeatWaitingAdapterOptions<T extends NamedSeatRecord> {
    gameId: string;
    maxPlayers: number;
    wsConfig: WebSocketConfig;
    storage: ClientStorage;
    getPlayerColor: (slotIndex: number) => string;
    getGame: (gameId: string, slotIndex: number | null) => Promise<T>;
    joinGame: (gameId: string, name: string, slotIndex?: number) => Promise<JoinGameResult>;
    startGame: (gameId: string, slotIndex: number, startAnyway: boolean) => Promise<void>;
    leaveGame: (gameId: string, slotIndex: number) => Promise<void>;
    moveSeat?: (gameId: string, fromSlotIndex: number, toSlotIndex: number) => Promise<void>;
    settingsLine: WaitingRoomSettingsLine<NamedSeatWaitingGame<T>>;
    copy: WaitingRoomCopy;
    joinMode?: JoinMode;
    hostCanStartWithOpenSlots?: boolean;
    startWithCurrentPlayers?: boolean;
    slotLabel?: (slotIndex: number, game: NamedSeatWaitingGame<T> | null) => string;
    canStartGame?: (game: NamedSeatWaitingGame<T> | null, currentPlayerId: number | null) => boolean;
}

export function createNamedSeatWaitingAdapter<T extends NamedSeatRecord>(
    options: CreateNamedSeatWaitingAdapterOptions<T>
): WaitingRoomAdapter<NamedSeatWaitingGame<T>> {
    const loadSeat = (id: string) => options.storage.loadGameCreator(id);

    return {
        maxPlayers: options.maxPlayers,
        wsConfig: options.wsConfig,
        joinMode: options.joinMode,
        hostCanStartWithOpenSlots: options.hostCanStartWithOpenSlots,
        startWithCurrentPlayers: options.startWithCurrentPlayers,
        slotLabel: options.slotLabel,
        canStartGame: options.canStartGame,
        copy: options.copy,
        storage: {
            loadGameCreator(id) {
                const info = loadSeat(id);
                if (!info || typeof info.playerSlotIndex !== 'number') return null;
                return {
                    playerId: info.playerId ?? String(info.playerSlotIndex),
                    playerSlotIndex: info.playerSlotIndex,
                    playerName: info.playerName,
                    isCreator: Boolean((info as { isCreator?: boolean }).isCreator),
                    ...(info.claimId ? { claimId: info.claimId } : {})
                };
            },
            saveGameCreator(id, record) {
                const existing = options.storage.loadGameCreator(id);
                options.storage.saveGameCreator(id, {
                    playerId: record.playerId,
                    playerSlotIndex: record.playerSlotIndex,
                    playerName: record.playerName,
                    ...(record.claimId || existing?.claimId
                        ? { claimId: record.claimId ?? existing?.claimId }
                        : {})
                });
            },
            clearGameCreator() {
                options.storage.removeGameCreator(options.gameId);
            },
            loadPlayerName: () => options.storage.loadPlayerName(),
            savePlayerName: name => options.storage.savePlayerName(name)
        },
        game: {
            async getGame(id) {
                const seat = loadSeat(id);
                const record = await options.getGame(id, seat?.playerSlotIndex ?? null);
                return toNamedSeatPending(record);
            },
            joinGame: (id, name, slotIndex) => options.joinGame(id, name, slotIndex),
            async startGame(id) {
                const seat = loadSeat(id);
                if (seat == null || typeof seat.playerSlotIndex !== 'number') {
                    throw new Error('You must be in the game to start it');
                }
                const record = await options.getGame(id, seat.playerSlotIndex);
                const startAnyway = record.players.some(player => !player.name?.trim());
                await options.startGame(id, seat.playerSlotIndex, startAnyway);
            },
            leaveGame: (id, slotIndex) => options.leaveGame(id, slotIndex),
            ...(options.moveSeat ? { moveSeat: options.moveSeat } : {})
        },
        buildSlotInfo: createPendingSlotInfoBuilder({
            maxPlayers: options.maxPlayers,
            getPlayerColor: options.getPlayerColor
        }),
        settingsLine: options.settingsLine
    };
}
