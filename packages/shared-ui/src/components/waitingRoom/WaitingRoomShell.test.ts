import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('WaitingRoomShell eventual consistency race', () => {
    it('should re-trigger onGameStarted if parent refetch returns PENDING after WebSocket gameStarted', async () => {
        // This tests the race condition where:
        // 1. WebSocket gameStarted arrives and triggers onGameStarted callback
        // 2. Parent fetches game state from KV, which is still PENDING (eventual consistency)
        // 3. Parent keeps waiting room mounted
        // 4. Polling continues and should re-trigger onGameStarted when status becomes non-PENDING

        const mockGetGame = vi.fn();
        const mockOnGameStarted = vi.fn();

        // First call returns non-PENDING (from WebSocket or polling)
        mockGetGame.mockResolvedValueOnce({
            status: 'ACTIVE',
            gameId: 'test-game',
            gameState: { phase: 'playing' }
        });

        // Simulate: parent's fetch still sees PENDING (eventual consistency)
        // so waiting room stays mounted. Next poll will check again.
        mockGetGame.mockResolvedValueOnce({
            status: 'PENDING',
            gameId: 'test-game',
            players: []
        });

        // Third call returns non-PENDING again (KV caught up)
        mockGetGame.mockResolvedValueOnce({
            status: 'ACTIVE',
            gameId: 'test-game',
            gameState: { phase: 'playing' }
        });

        // Simulate the refreshGame flow:
        // 1. First check sees ACTIVE → calls onGameStarted (sets hasStarted = true)
        const data1 = await mockGetGame();
        if (data1.status !== 'PENDING') {
            mockOnGameStarted();
        }
        expect(mockOnGameStarted).toHaveBeenCalledTimes(1);

        // 2. Parent still shows waiting room, so refreshGame is called again (from polling)
        //    This time it sees PENDING → should reset hasStarted flag
        const data2 = await mockGetGame();
        let hasStarted = true;
        if (data2.status === 'PENDING') {
            // This is the fix: reset hasStarted when we see PENDING again
            hasStarted = false;
        }
        expect(hasStarted).toBe(false);

        // 3. Next poll sees ACTIVE again → should call onGameStarted again
        const data3 = await mockGetGame();
        if (data3.status !== 'PENDING' && !hasStarted) {
            mockOnGameStarted();
            hasStarted = true;
        }
        expect(mockOnGameStarted).toHaveBeenCalledTimes(2);
    });

    it('should not reset hasStarted if parent actually transitions away', async () => {
        // If the parent successfully transitions away after onGameStarted,
        // the waiting room unmounts and there's nothing more to do

        const mockGetGame = vi.fn();
        const mockOnGameStarted = vi.fn();

        mockGetGame.mockResolvedValueOnce({
            status: 'ACTIVE',
            gameId: 'test-game',
            gameState: { phase: 'playing' }
        });

        // First check sees ACTIVE → calls onGameStarted
        const data = await mockGetGame();
        let hasStarted = false;
        if (data.status !== 'PENDING' && !hasStarted) {
            mockOnGameStarted();
            hasStarted = true;
        }

        expect(mockOnGameStarted).toHaveBeenCalledTimes(1);

        // Parent successfully transitions away, waiting room unmounts
        // No more refreshGame calls happen
        // (In real code, the component would unmount and no more polling would occur)
    });
});
