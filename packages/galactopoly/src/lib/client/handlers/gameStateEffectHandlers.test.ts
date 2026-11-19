import { describe, expect, it, vi } from 'vitest';
import { createEliminationHandler, createVictoryHandler } from './gameStateEffectHandlers';
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';

describe('gameStateEffectHandlers', () => {
    it('waits for eliminated player animations before showing victory', async () => {
        const waitCalls: number[] = [];
        let showVictory = false;

        const handler = createVictoryHandler({
            setShowVictoryModal: value => {
                showVictory = value;
            },
            setHasShownVictoryModal: () => {},
            waitForPlayerAnimations: async slot => {
                waitCalls.push(slot);
            }
        });

        const state = {
            eliminatedPlayers: [1]
        } as GalactopolyGameStateData;

        handler({ slotIndex: 0, name: 'Winner' }, state);
        await vi.waitFor(() => {
            expect(showVictory).toBe(true);
        });

        expect(waitCalls).toEqual([1]);
    });

    it('skips elimination dialog when game is already completed', async () => {
        let showDialog = false;
        const handler = createEliminationHandler({
            getPlayerEvents: () => [],
            setEliminatedPlayer: () => {},
            setBankruptcyMessage: () => {},
            setShowEliminationDialog: value => {
                showDialog = value;
            },
            addShownElimination: () => {},
            waitForPlayerAnimations: async () => {}
        });

        handler({ slotIndex: 1, name: 'AI', token: 'rocket' }, {
            status: 'COMPLETED',
            eliminatedPlayers: [1]
        } as GalactopolyGameStateData);

        await Promise.resolve();
        expect(showDialog).toBe(false);
    });
});
