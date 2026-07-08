import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WebSocketConfig } from '../platform/config';
import { createLobbyNotifier } from './lobbyNotifier';

const sendNotification = vi.fn();

vi.mock('./notifications', () => ({
    getLobbyGameId: (id: string) => `lobby-${id}`,
    sendNotification: (...args: unknown[]) => sendNotification(...args)
}));

const config = { workerUrl: 'https://worker.example' } as WebSocketConfig;

describe('createLobbyNotifier', () => {
    beforeEach(() => {
        sendNotification.mockReset();
        sendNotification.mockResolvedValue(undefined);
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

        expect(sendNotification).toHaveBeenCalledWith(
            expect.objectContaining({
                gameId: 'lobby-world-conflict',
                message: expect.objectContaining({
                    type: 'lobbyUpdate',
                    event: 'gameCreated',
                    game: summary
                })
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

        expect(sendNotification).toHaveBeenCalledWith(
            expect.objectContaining({
                gameId: 'lobby-depths-and-dragons',
                message: expect.objectContaining({
                    type: 'lobbyUpdate',
                    event: 'gameUpdated',
                    gameId: 'dnd-1',
                    game: summary
                })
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

        expect(sendNotification).not.toHaveBeenCalled();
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

        expect(sendNotification).toHaveBeenCalledWith(
            expect.objectContaining({
                gameId: 'lobby-fermi-showdown',
                message: expect.objectContaining({
                    type: 'lobbyUpdate',
                    event: 'gameRemoved',
                    gameId: 'fermi-1'
                })
            })
        );
    });
});
