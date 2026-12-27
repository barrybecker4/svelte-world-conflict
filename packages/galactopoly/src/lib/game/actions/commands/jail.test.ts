import { describe, expect, it, vi, afterEach } from 'vitest';
import { GalactopolyGameStateFactory } from '#lib/game/state/GalactopolyGameStateFactory.js';
import type { GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { applyJailAction } from './jail';
import { applyBuyProperty } from './property';
import { reduceGalactopoly } from '../reduce';
import { TurnManager } from '#lib/game/mechanics/TurnManager.js';
import { DiceRoller } from '#lib/game/mechanics/DiceRoller.js';

const defaultSettings: GameSettings = {
    planetsCostMultiple: 1,
    fixedLotteryPayout: 500,
    lotteryIncludesFees: true,
    hyperwarpPassingAmount: 200
};

function createJailedState(seed = 'jail-action-test') {
    const playerSlots: PlayerSlot[] = [
        { slotIndex: 0, type: 'Set', defaultName: 'Alice' },
        { slotIndex: 1, type: 'Set', defaultName: 'Bob' }
    ];
    const gs = GalactopolyGameStateFactory.createInitialState('gp-jail', playerSlots, defaultSettings, seed);
    gs.currentPlayerSlot = 0;
    gs.putPlayerInJail(0);
    gs.setPlayerPosition(0, 0);
    gs.state.hasRolled = false;
    return gs;
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('applyJailAction roll-doubles', () => {
    it('releases on doubles and records the same dice in state, replay, and log events', () => {
        const gs = createJailedState();
        vi.spyOn(gs.rng, 'nextInt').mockReturnValueOnce(4).mockReturnValueOnce(4);

        const result = applyJailAction(gs, 0, 'roll-doubles');

        expect(gs.isPlayerInJail(0)).toBe(false);
        expect(gs.state.lastDiceRoll).toEqual({ die1: 4, die2: 4, total: 8, isDoubles: true });
        expect(result.extra?.isDoubles).toBe(true);

        const replayDice = result.presentation.movementReplays?.[0]?.diceRoll;
        expect(replayDice).toEqual({ die1: 4, die2: 4, total: 8 });

        const messages = (result.presentation.playerEvents ?? []).map(e => e.message);
        expect(messages.some(m => m.includes('rolls doubles') && m.includes('4 and 4'))).toBe(true);
        expect(messages.some(m => m.includes('rolled 4 and 4') && m.includes('doubles'))).toBe(true);
        expect(messages.every(m => !m.includes('rolled 1 and 2'))).toBe(true);
    });

    it('marks hasRolled so the turn can end after escaping with doubles (no extra roll)', () => {
        const gs = createJailedState();
        vi.spyOn(gs.rng, 'nextInt').mockReturnValueOnce(3).mockReturnValueOnce(3);

        applyJailAction(gs, 0, 'roll-doubles');

        expect(gs.state.hasRolled).toBe(true);
        expect(gs.state.doublesCount).toBe(0);
        // Escape with 3+3 lands on an unowned property — resolve Buy first.
        expect(gs.state.pendingPurchase).toBeDefined();
        expect(TurnManager.canEndTurn(gs, 0)).toBe(false);
        applyBuyProperty(gs, 0, gs.state.pendingPurchase!.propertyId);
        expect(TurnManager.canEndTurn(gs, 0)).toBe(true);
    });

    it('keeps failed non-doubles roll on lastDiceRoll and does not claim doubles in the log', () => {
        const gs = createJailedState();
        vi.spyOn(gs.rng, 'nextInt').mockReturnValueOnce(1).mockReturnValueOnce(2);

        const result = applyJailAction(gs, 0, 'roll-doubles');

        expect(gs.isPlayerInJail(0)).toBe(true);
        expect(gs.state.lastDiceRoll).toEqual({ die1: 1, die2: 2, total: 3, isDoubles: false });
        expect(result.extra?.isDoubles).toBe(false);

        const messages = (result.presentation.playerEvents ?? []).map(e => e.message);
        expect(messages.some(m => m.includes('attempts to roll doubles') && m.includes('1 and 2'))).toBe(true);
        expect(messages.every(m => !m.includes('rolls doubles and gets out'))).toBe(true);
        expect(messages.every(m => !/rolled \d+ and \d+.*doubles/.test(m))).toBe(true);
    });

    it('includes rollResult in presentation so clients can apply authoritative dice', () => {
        const gs = createJailedState();
        vi.spyOn(gs.rng, 'nextInt').mockReturnValueOnce(2).mockReturnValueOnce(2);

        const result = applyJailAction(gs, 0, 'roll-doubles');

        expect(result.presentation.rollResult).toEqual({
            die1: 2,
            die2: 2,
            total: 4,
            isDoubles: true
        });
    });

    it('includes rollResult on failed jail doubles so clients can show the attempt', () => {
        const gs = createJailedState();
        vi.spyOn(gs.rng, 'nextInt').mockReturnValueOnce(1).mockReturnValueOnce(2);

        const result = applyJailAction(gs, 0, 'roll-doubles');

        expect(result.presentation.rollResult).toEqual({
            die1: 1,
            die2: 2,
            total: 3,
            isDoubles: false
        });
    });
});

describe('reduceGalactopoly jailAction authoritative dice', () => {
    it('uses wire presentation dice when replaying jail doubles escape (not a fresh local roll)', () => {
        const state = createJailedState('jail-auth-wire').toJSON();
        const authoritative = { die1: 5, die2: 5, total: 10, isDoubles: true };
        const fromPos = state.playerPositions[0] ?? 0;

        // If jail ignore wire dice, DiceRoller.roll would keep the player in jail with 1+2
        vi.spyOn(DiceRoller, 'roll').mockReturnValue({
            die1: 1,
            die2: 2,
            total: 3,
            isDoubles: false
        });

        reduceGalactopoly(
            state,
            { type: 'jailAction', playerSlot: 0, action: 'roll-doubles' },
            {
                wirePresentation: {
                    rollResult: authoritative,
                    movementReplays: [
                        {
                            id: 'jail-escape-1',
                            playerSlotIndex: 0,
                            fromPosition: fromPos,
                            toPosition: (fromPos + 10) % 40,
                            spaces: 10,
                            isDiagonal: false,
                            timestamp: Date.now(),
                            diceRoll: { die1: 5, die2: 5, total: 10 }
                        }
                    ]
                }
            }
        );

        expect(state.lastDiceRoll).toEqual(authoritative);
        expect(state.playersInJail?.[0]).toBeUndefined();
    });
});
