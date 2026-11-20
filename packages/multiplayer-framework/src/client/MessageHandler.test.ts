import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MessageHandler } from './MessageHandler';
import type { StandardMessage } from '../shared';

describe('MessageHandler', () => {
    let handler: MessageHandler<{ test: string }>;

    beforeEach(() => {
        handler = new MessageHandler<{ test: string }>();
        vi.clearAllMocks();
    });

    describe('handleMessage', () => {
        describe('subscribed message', () => {
            it('should handle subscribed message without throwing', () => {
                // Note: subscribed callback is not publicly accessible,
                // but the message should be handled without errors
                const message: StandardMessage = {
                    type: 'subscribed',
                    gameId: 'test-game-123'
                };

                expect(() => handler.handleMessage(message)).not.toThrow();
            });
        });

        describe('gameUpdate message', () => {
            it('should call gameUpdate callback with gameState and message', () => {
                const callback = vi.fn();
                handler.onGameUpdate(callback);

                const gameState = { test: 'update-data' };
                const message: StandardMessage<{ test: string }> = {
                    type: 'gameUpdate',
                    gameId: 'test-game-123',
                    gameState
                };

                handler.handleMessage(message);

                expect(callback).toHaveBeenCalledOnce();
                expect(callback).toHaveBeenCalledWith(gameState, message);
            });

            it('should not throw if gameUpdate callback is not set', () => {
                const message: StandardMessage<{ test: string }> = {
                    type: 'gameUpdate',
                    gameId: 'test-game-123',
                    gameState: { test: 'data' }
                };

                expect(() => handler.handleMessage(message)).not.toThrow();
            });
        });

        describe('gameStarted message', () => {
            it('should call gameStarted callback with gameState', () => {
                const callback = vi.fn();
                handler.onGameStarted(callback);

                const gameState = { test: 'started-data' };
                const message: StandardMessage<{ test: string }> = {
                    type: 'gameStarted',
                    gameId: 'test-game-123',
                    gameState
                };

                handler.handleMessage(message);

                expect(callback).toHaveBeenCalledOnce();
                expect(callback).toHaveBeenCalledWith(gameState);
            });
        });

        describe('playerJoined message', () => {
            it('should call playerJoined callback with gameState', () => {
                const callback = vi.fn();
                handler.onPlayerJoined(callback);

                const gameState = { test: 'joined-data' };
                const message: StandardMessage<{ test: string }> = {
                    type: 'playerJoined',
                    gameId: 'test-game-123',
                    gameState
                };

                handler.handleMessage(message);

                expect(callback).toHaveBeenCalledOnce();
                expect(callback).toHaveBeenCalledWith(gameState);
            });
        });

        describe('gameEnded message', () => {
            it('should call gameEnded callback with gameState', () => {
                const callback = vi.fn();
                handler.onGameEnded(callback);

                const gameState = { test: 'ended-data' };
                const message: StandardMessage<{ test: string }> = {
                    type: 'gameEnded',
                    gameId: 'test-game-123',
                    gameState
                };

                handler.handleMessage(message);

                expect(callback).toHaveBeenCalledOnce();
                expect(callback).toHaveBeenCalledWith(gameState);
            });
        });

        describe('pong message', () => {
            it('should handle pong message without throwing', () => {
                // Note: pong callback is not publicly accessible,
                // but the message should be handled without errors
                const timestamp = 1234567890;
                const message: StandardMessage = {
                    type: 'pong',
                    timestamp
                };

                expect(() => handler.handleMessage(message)).not.toThrow();
            });

            it('forwards pong to a custom handler (tick-room RTT)', () => {
                const pongHandler = vi.fn();
                handler.on('pong', pongHandler);
                const message: StandardMessage = { type: 'pong', timestamp: 42 };

                handler.handleMessage(message);

                expect(pongHandler).toHaveBeenCalledWith(message);
            });

            it('should handle pong message without timestamp gracefully', () => {
                const message: StandardMessage = {
                    type: 'pong'
                };

                expect(() => handler.handleMessage(message)).not.toThrow();
            });
        });

        describe('error message', () => {
            it('should call error callback with error text from error property', () => {
                const callback = vi.fn();
                handler.onError(callback);

                const message: StandardMessage = {
                    type: 'error',
                    error: 'Test error message'
                };

                handler.handleMessage(message);

                expect(callback).toHaveBeenCalledOnce();
                expect(callback).toHaveBeenCalledWith('Test error message');
            });

            it('should fall back to gameState.error if error property is missing', () => {
                const callback = vi.fn();
                handler.onError(callback);

                const message: StandardMessage = {
                    type: 'error',
                    gameId: 'test-game',
                    gameState: { error: 'Error in gameState' } as any
                };

                handler.handleMessage(message);

                expect(callback).toHaveBeenCalledOnce();
                expect(callback).toHaveBeenCalledWith('Error in gameState');
            });

            it('should use default error message if neither error nor gameState.error exists', () => {
                const callback = vi.fn();
                handler.onError(callback);

                const message: StandardMessage = {
                    type: 'error',
                    gameId: 'test-game',
                    gameState: {} as any
                };

                handler.handleMessage(message);

                expect(callback).toHaveBeenCalledOnce();
                expect(callback).toHaveBeenCalledWith('Unknown server error');
            });
        });

        describe('unsubscribed message', () => {
            it('should handle unsubscribed message without throwing', () => {
                // Note: unsubscribed callback is not publicly accessible,
                // but the message should be handled without errors
                const message: StandardMessage = {
                    type: 'unsubscribed',
                    gameId: 'test-game-123'
                };

                expect(() => handler.handleMessage(message)).not.toThrow();
            });
        });

        describe('custom message types', () => {
            it('should call custom handler for registered message type', () => {
                const callback = vi.fn();
                handler.on('customMessage', callback);

                const message: StandardMessage = {
                    type: 'customMessage',
                    gameId: 'test-game',
                    gameState: { test: 'custom-data' }
                };

                handler.handleMessage(message);

                expect(callback).toHaveBeenCalledOnce();
                expect(callback).toHaveBeenCalledWith({ test: 'custom-data' });
            });

            it('should pass whole message if gameState is not available', () => {
                const callback = vi.fn();
                handler.on('customMessage', callback);

                const message: StandardMessage = {
                    type: 'customMessage',
                    timestamp: 123
                };

                handler.handleMessage(message);

                expect(callback).toHaveBeenCalledOnce();
                expect(callback).toHaveBeenCalledWith(message);
            });

            it('should call lobbyUpdate handler with the full message', () => {
                const callback = vi.fn();
                handler.on('lobbyUpdate', callback);

                const message = {
                    type: 'lobbyUpdate' as const,
                    event: 'gameCreated' as const,
                    timestamp: 1,
                    game: { gameId: 'lobby-g1', status: 'PENDING', playerCount: 1, maxPlayers: 4, createdAt: 2 }
                };

                handler.handleMessage(message as StandardMessage);

                expect(callback).toHaveBeenCalledOnce();
                expect(callback).toHaveBeenCalledWith(message);
            });

            it('should not call error callback for known framework messages (subscribe, unsubscribe, ping)', () => {
                const errorCallback = vi.fn();
                handler.onError(errorCallback);

                const messages: StandardMessage[] = [
                    { type: 'subscribe', gameId: 'test' } as any,
                    { type: 'unsubscribe' } as any,
                    { type: 'ping', timestamp: 123 } as any
                ];

                messages.forEach(msg => handler.handleMessage(msg));

                expect(errorCallback).not.toHaveBeenCalled();
            });

            it('should call error callback for unknown message types', () => {
                const errorCallback = vi.fn();
                handler.onError(errorCallback);

                const message: StandardMessage = {
                    type: 'unknownMessageType',
                    gameId: 'test-game'
                } as any;

                handler.handleMessage(message);

                expect(errorCallback).toHaveBeenCalledOnce();
                expect(errorCallback).toHaveBeenCalledWith('Unknown message type: unknownMessageType');
            });
        });

        describe('error handling', () => {
            it('should catch and handle errors in callback execution', () => {
                const errorCallback = vi.fn();
                handler.onError(errorCallback);

                const gameUpdateCallback = vi.fn(() => {
                    throw new Error('Callback error');
                });
                handler.onGameUpdate(gameUpdateCallback);

                const message: StandardMessage<{ test: string }> = {
                    type: 'gameUpdate',
                    gameId: 'test-game',
                    gameState: { test: 'data' }
                };

                handler.handleMessage(message);

                expect(errorCallback).toHaveBeenCalledOnce();
                expect(errorCallback).toHaveBeenCalledWith('Error processing message');
            });

            it('should handle malformed messages gracefully', () => {
                const errorCallback = vi.fn();
                handler.onError(errorCallback);

                // This should not throw, but should trigger error callback if message processing fails
                const message = {
                    type: 'gameUpdate'
                    // Missing required fields
                } as any;

                // Should not throw
                expect(() => handler.handleMessage(message)).not.toThrow();
            });
        });
    });

    describe('callback registration', () => {
        it('should register and call onGameUpdate', () => {
            const callback = vi.fn();
            handler.onGameUpdate(callback);

            const message: StandardMessage<{ test: string }> = {
                type: 'gameUpdate',
                gameId: 'test',
                gameState: { test: 'data' }
            };

            handler.handleMessage(message);
            expect(callback).toHaveBeenCalled();
        });

        it('should register and call onGameStarted', () => {
            const callback = vi.fn();
            handler.onGameStarted(callback);

            handler.triggerConnected();
            // Note: gameStarted is triggered by message, not directly
            const message: StandardMessage<{ test: string }> = {
                type: 'gameStarted',
                gameId: 'test',
                gameState: { test: 'data' }
            };
            handler.handleMessage(message);
            expect(callback).toHaveBeenCalled();
        });

        it('should register and call onPlayerJoined', () => {
            const callback = vi.fn();
            handler.onPlayerJoined(callback);

            const message: StandardMessage<{ test: string }> = {
                type: 'playerJoined',
                gameId: 'test',
                gameState: { test: 'data' }
            };
            handler.handleMessage(message);
            expect(callback).toHaveBeenCalled();
        });

        it('should register and call onGameEnded', () => {
            const callback = vi.fn();
            handler.onGameEnded(callback);

            const message: StandardMessage<{ test: string }> = {
                type: 'gameEnded',
                gameId: 'test',
                gameState: { test: 'data' }
            };
            handler.handleMessage(message);
            expect(callback).toHaveBeenCalled();
        });

        it('should register and call onError', () => {
            const callback = vi.fn();
            handler.onError(callback);

            handler.triggerError('test error');
            expect(callback).toHaveBeenCalledWith('test error');
        });

        it('should register and call onConnected', () => {
            const callback = vi.fn();
            handler.onConnected(callback);

            handler.triggerConnected();
            expect(callback).toHaveBeenCalledOnce();
        });

        it('should register and call onDisconnected', () => {
            const callback = vi.fn();
            handler.onDisconnected(callback);

            handler.triggerDisconnected();
            expect(callback).toHaveBeenCalledOnce();
        });

        it('should support custom message handlers with typed payloads', () => {
            interface CustomPayload {
                customField: string;
            }

            const callback = vi.fn<(data: CustomPayload) => void>();
            handler.on<CustomPayload>('customType', callback);

            const message: StandardMessage = {
                type: 'customType',
                gameId: 'test',
                gameState: { customField: 'value' } as any
            };

            handler.handleMessage(message);

            expect(callback).toHaveBeenCalledOnce();
            expect(callback).toHaveBeenCalledWith({ customField: 'value' });
        });

        it('should pass full gameSnapshot envelope to custom handlers', () => {
            const callback = vi.fn();
            handler.on('gameSnapshot', callback);

            const message = {
                type: 'gameSnapshot',
                gameId: 'g1',
                gameState: { tick: 3 },
                seq: 3,
                lastUpdateAt: 100
            } as StandardMessage;

            handler.handleMessage(message);

            expect(callback).toHaveBeenCalledOnce();
            expect(callback).toHaveBeenCalledWith(message);
        });

        it('should pass full gameAction envelope to custom handlers', () => {
            const callback = vi.fn();
            handler.on('gameAction', callback);

            const message = {
                type: 'gameAction',
                gameId: 'g1',
                seq: 4,
                action: { type: 'tickFrame', tick: 4, inputs: [] },
                lastUpdateAt: 200
            } as StandardMessage;

            handler.handleMessage(message);

            expect(callback).toHaveBeenCalledOnce();
            expect(callback).toHaveBeenCalledWith(message);
        });
    });

    describe('clearCallbacks', () => {
        it('should clear all standard callbacks', () => {
            const gameUpdateCallback = vi.fn();
            const errorCallback = vi.fn();
            handler.onGameUpdate(gameUpdateCallback);
            handler.onError(errorCallback);

            handler.clearCallbacks();

            const message: StandardMessage<{ test: string }> = {
                type: 'gameUpdate',
                gameId: 'test',
                gameState: { test: 'data' }
            };
            handler.handleMessage(message);

            expect(gameUpdateCallback).not.toHaveBeenCalled();
        });

        it('should clear all custom handlers', () => {
            const customCallback = vi.fn();
            handler.on('customType', customCallback);

            handler.clearCallbacks();

            const message: StandardMessage = {
                type: 'customType',
                gameId: 'test',
                gameState: { test: 'data' }
            };
            handler.handleMessage(message);

            expect(customCallback).not.toHaveBeenCalled();
        });
    });

    describe('trigger methods', () => {
        it('should trigger connected callback', () => {
            const callback = vi.fn();
            handler.onConnected(callback);

            handler.triggerConnected();
            expect(callback).toHaveBeenCalledOnce();
        });

        it('should trigger disconnected callback', () => {
            const callback = vi.fn();
            handler.onDisconnected(callback);

            handler.triggerDisconnected();
            expect(callback).toHaveBeenCalledOnce();
        });

        it('should trigger error callback', () => {
            const callback = vi.fn();
            handler.onError(callback);

            handler.triggerError('test error');
            expect(callback).toHaveBeenCalledWith('test error');
        });

        it('should not throw if callbacks are not set', () => {
            expect(() => handler.triggerConnected()).not.toThrow();
            expect(() => handler.triggerDisconnected()).not.toThrow();
            expect(() => handler.triggerError('error')).not.toThrow();
        });
    });
});
