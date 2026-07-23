import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WebSocketConfig } from '../platform/config';
import type { BaseMessage } from '../protocol';
import { createLobbyNotifier, getLobbyChannelId } from './lobbyNotifier';
import { postNotification } from './transport';

vi.mock('./transport', async importOriginal => {
    const actual = await importOriginal<typeof import('./transport')>();
    return {
        ...actual,
        postNotification: vi.fn()
    };
});

const config = { workerUrl: 'https://worker.example' } as WebSocketConfig;
const postNotificationMock = vi.mocked(postNotification);

describe('getLobbyChannelId', () => {
    it('prefixes the game identifier', () => {
        expect(getLobbyChannelId('galactic-conflict')).toBe('lobby-galactic-conflict');
        expect(getLobbyChannelId('world-conflict')).toBe('lobby-world-conflict');
        expect(getLobbyChannelId('fermi-showdown')).toBe('lobby-fermi-showdown');
        expect(getLobbyChannelId('depths-and-dragons')).toBe('lobby-depths-and-dragons');
    });
});

describe('createLobbyNotifier', () => {
    beforeEach(() => {
        postNotificationMock.mockReset();
        postNotificationMock.mockResolvedValue(undefined);
    });

    afterEach(() => {
        vi.clearAllMocks();
    });

    it('sends gameCreated with summary to the lobby channel', async () => {
        const notifier = createLobbyNotifier({
            gameIdentifier: 'world-conflict',
            config,
            toSummary: game => game as never
        });
        const summary = {
            gameId: 'wc-1',
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 4,
            createdAt: 100
        };

        await notifier.lobbyGameCreated(summary);

        expect(postNotificationMock).toHaveBeenCalledWith(
            expect.objectContaining({
                gameId: 'lobby-world-conflict',
                onFailure: 'swallow',
                message: expect.objectContaining({
                    type: 'lobbyUpdate',
                    event: 'gameCreated',
                    game: summary
                }) as BaseMessage
            })
        );
    });

    it('sends gameUpdated with gameId and summary', async () => {
        const notifier = createLobbyNotifier({
            gameIdentifier: 'depths-and-dragons',
            config,
            toSummary: game => game as never
        });
        const summary = {
            gameId: 'dnd-1',
            status: 'PENDING',
            playerCount: 2,
            maxPlayers: 3,
            createdAt: 100
        };

        await notifier.lobbyGameUpdated(summary);

        expect(postNotificationMock).toHaveBeenCalledWith(
            expect.objectContaining({
                gameId: 'lobby-depths-and-dragons',
                message: expect.objectContaining({
                    type: 'lobbyUpdate',
                    event: 'gameUpdated',
                    gameId: 'dnd-1',
                    game: summary
                }) as BaseMessage
            })
        );
    });

    it('uses custom sendLobbyMessage when provided', async () => {
        const customSend = vi.fn().mockResolvedValue(undefined);
        const notifier = createLobbyNotifier({
            gameIdentifier: 'world-conflict',
            config,
            toSummary: game => game as never,
            sendLobbyMessage: customSend
        });
        const summary = {
            gameId: 'wc-1',
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 4,
            createdAt: 100
        };

        await notifier.lobbyGameUpdated(summary);

        expect(postNotificationMock).not.toHaveBeenCalled();
        expect(customSend).toHaveBeenCalledWith(
            expect.objectContaining({
                type: 'lobbyUpdate',
                event: 'gameUpdated',
                gameId: 'wc-1',
                game: summary
            })
        );
    });

    it('sends gameRemoved with gameId only', async () => {
        const notifier = createLobbyNotifier({
            gameIdentifier: 'fermi-showdown',
            config,
            toSummary: () => ({
                gameId: 'unused',
                status: 'PENDING',
                playerCount: 0,
                maxPlayers: 4,
                createdAt: 0
            })
        });

        await notifier.lobbyGameRemoved('fermi-1');

        expect(postNotificationMock).toHaveBeenCalledWith(
            expect.objectContaining({
                gameId: 'lobby-fermi-showdown',
                message: expect.objectContaining({
                    type: 'lobbyUpdate',
                    event: 'gameRemoved',
                    gameId: 'fermi-1'
                }) as BaseMessage
            })
        );
    });
});
