/**
 * Regression for #557: after a human goes bankrupt, remaining humans must still
 * be able to roll on subsequent turns (exact turnOrder from the stuck live game).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createTestGameState, createTestPlayer } from './testHelpers';
import { TurnManager, nextActiveSlotAfter } from '../TurnManager';
import { reduceGalactopoly } from '#lib/game/actions/reduce.js';
import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { applyBankrupt } from '#lib/game/actions/commands/turn.js';

describe('bankruptcy continue play (#557)', () => {
    it('nextActiveSlotAfter skips an eliminated seat mid turnOrder', () => {
        const active = [
            createTestPlayer(1, 'Minion'),
            createTestPlayer(3, 'Strategizer'),
            createTestPlayer(2, 'Researcher')
        ];
        // Live room 3XTT order: Minion → Strategizer → Researcher → Chief of Staff
        expect(nextActiveSlotAfter(0, active, [1, 3, 2, 0])).toBe(1);
        // Eliminating a middle seat must not jump to the first active player
        expect(nextActiveSlotAfter(1, active, [0, 1, 3, 2])).toBe(3);
    });

    it('eliminatePlayer advances to the next seat after the bankrupt player in turnOrder', () => {
        const state = createTestGameState({
            players: [
                createTestPlayer(0, 'Chief of Staff'),
                createTestPlayer(1, 'Minion'),
                createTestPlayer(2, 'Researcher'),
                createTestPlayer(3, 'Strategizer')
            ],
            currentPlayerSlot: 0
        });
        // Order where 0 is not last — old findIndex===-1 bug would wrongly pick Minion (index 0)
        state.state.turnOrder = [1, 0, 3, 2];
        state.state.currentPlayerSlot = 0;

        TurnManager.eliminatePlayer(state, 0);

        expect(state.isPlayerEliminated(0)).toBe(true);
        expect(state.currentPlayerSlot).toBe(3);
        expect(state.state.hasRolled).toBe(false);
    });

    it('after current player bankrupts, the next two humans can still roll and end turns', () => {
        const state = createTestGameState({
            players: [
                createTestPlayer(0, 'Chief of Staff'),
                createTestPlayer(1, 'Minion'),
                createTestPlayer(2, 'Researcher'),
                createTestPlayer(3, 'Strategizer')
            ],
            playerCredits: { 0: 50, 1: 1500, 2: 1500, 3: 1500 },
            currentPlayerSlot: 0
        });
        state.state.turnOrder = [1, 3, 2, 0];
        state.state.currentPlayerSlot = 0;
        state.state.hasRolled = true;

        applyBankrupt(state, 0);
        expect(state.isPlayerEliminated(0)).toBe(true);
        expect(state.currentPlayerSlot).toBe(1);
        expect(state.state.hasRolled).toBe(false);

        // Authoritative dice come from wirePresentation (client/server replay path)
        reduceGalactopoly(
            state.state,
            { type: 'roll', playerSlot: 1 },
            {
                wirePresentation: {
                    rollResult: { die1: 2, die2: 3, total: 5, isDoubles: false }
                }
            }
        );
        expect(state.state.hasRolled).toBe(true);
        // Advance past Minion (landing resolution is orthogonal to the #557 stall)
        TurnManager.advanceTurn(state);
        expect(state.currentPlayerSlot).toBe(3);
        expect(state.state.hasRolled).toBe(false);

        // Strategizer must be able to roll — this is the stall reported in #557
        reduceGalactopoly(
            state.state,
            { type: 'roll', playerSlot: 3 },
            {
                wirePresentation: {
                    rollResult: { die1: 2, die2: 3, total: 5, isDoubles: false }
                }
            }
        );
        expect(state.state.hasRolled).toBe(true);
        expect(state.currentPlayerSlot).toBe(3);
    });

    it('production stuck snapshot gp-771c045e164d is still rollable for Strategizer (slot 3)', () => {
        // Fixture captured from the live stuck game (server state remained rollable).
        const raw = readFileSync(
            new URL('./fixtures/stuck-after-bankruptcy-gp-771c045e164d.json', import.meta.url),
            'utf8'
        );
        const data = JSON.parse(raw) as { gameState: Record<string, unknown>; actionSeq: number };
        const gs = GalactopolyGameState.fromJSON(data.gameState as never);

        expect(gs.state.status).toBe('ACTIVE');
        expect(gs.currentPlayerSlot).toBe(3);
        expect(gs.state.hasRolled).toBe(false);
        expect(gs.state.eliminatedPlayers).toEqual([0]);

        reduceGalactopoly(
            gs.state,
            { type: 'roll', playerSlot: 3 },
            {
                wirePresentation: {
                    rollResult: { die1: 1, die2: 2, total: 3, isDoubles: false }
                }
            }
        );

        expect(gs.state.hasRolled).toBe(true);
    });
});
