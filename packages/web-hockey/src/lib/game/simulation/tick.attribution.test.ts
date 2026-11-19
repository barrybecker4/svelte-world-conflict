import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state/WebHockeyStateFactory.js';
import { simulateTick } from '#lib/game/simulation/tick.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { moveMallet } from '#lib/game/physics/malletContact.js';
import { pickShotTarget, processWebHockeyAI } from '#lib/game/ai/WebHockeyAI.js';
import { getPlayerColor } from '#lib/game/constants/playerConfigs.js';

describe('simulateTick Goal attribution', () => {
    it('null lastTouch: no Face-off, no Goal SFX, stays playing', () => {
        const state = createInitialState(
            'tick-null',
            [
                { slotIndex: 0, name: 'A', color: getPlayerColor(0), isAI: false },
                { slotIndex: 1, name: 'B', color: getPlayerColor(1), isAI: true }
            ],
            { tableSize: 2, scoreTo: 7 }
        );
        state.phase = 'playing';
        state.lastTouchSlot = null;
        state.faceoffTicksRemaining = 0;

        const goal = state.table.goals[0]!;
        const r = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS;
        // Place just inside so one integrate step crosses outward.
        state.puck.x = goal.midX - goal.outwardX * (r * 0.2);
        state.puck.y = goal.midY - goal.outwardY * (r * 0.2);
        state.puck.vx = goal.outwardX * 600;
        state.puck.vy = goal.outwardY * 600;

        const scoresBefore = { ...state.scores };
        simulateTick(state);

        expect(state.phase).toBe('playing');
        expect(state.scores).toEqual(scoresBefore);
        expect(state.sfxEvents.some(e => e.kind === 'goal')).toBe(false);
        expect(state.faceoffTicksRemaining).toBe(0);
    });

    it('valid lastTouch: scores and Face-off', () => {
        const state = createInitialState(
            'tick-score',
            [
                { slotIndex: 0, name: 'A', color: getPlayerColor(0), isAI: false },
                { slotIndex: 1, name: 'B', color: getPlayerColor(1), isAI: true }
            ],
            { tableSize: 2, scoreTo: 7 }
        );
        state.phase = 'playing';
        state.lastTouchSlot = 1;

        const goal = state.table.goals[0]!;
        const r = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS;
        state.puck.x = goal.midX - goal.outwardX * (r * 0.2);
        state.puck.y = goal.midY - goal.outwardY * (r * 0.2);
        state.puck.vx = goal.outwardX * 600;
        state.puck.vy = goal.outwardY * 600;

        simulateTick(state);

        expect(state.phase).toBe('faceoff');
        expect(state.scores[1]).toBe(1);
        expect(state.sfxEvents.some(e => e.kind === 'goal')).toBe(true);
        expect(state.faceoffTicksRemaining).toBeGreaterThan(0);
    });
});

describe('moveMallet', () => {
    it('AI-style fast sweep hits the Puck instead of tunneling', () => {
        const state = createInitialState(
            'move-sweep',
            [
                { slotIndex: 0, name: 'A', color: getPlayerColor(0), isAI: false },
                { slotIndex: 1, name: 'B', color: getPlayerColor(1), isAI: true }
            ],
            { tableSize: 2, scoreTo: 7 }
        );
        state.phase = 'playing';
        state.puck = { x: 0, y: 0, vx: 0, vy: 0 };
        const m = state.mallets[0]!;
        m.x = -80;
        m.y = 0;
        m.vx = 900;
        m.vy = 0;

        const closing = moveMallet(state, 0, 80, 0, { vx: 900, vy: 0 });
        expect(closing).toBeGreaterThan(0);
        expect(state.lastTouchSlot).toBe(0);
        expect(Math.hypot(state.puck.vx, state.puck.vy)).toBeGreaterThan(100);
    });
});

describe('pickShotTarget', () => {
    it('skips sealed Goals when choosing an offensive target', () => {
        const state = createInitialState(
            'shot-sealed',
            [
                { slotIndex: 0, name: 'A', color: getPlayerColor(0), isAI: false },
                { slotIndex: 1, name: 'B', color: getPlayerColor(1), isAI: true, difficulty: 'hard' },
                { slotIndex: 2, name: 'C', color: getPlayerColor(2), isAI: true }
            ],
            { tableSize: 3, scoreTo: 7 }
        );
        // Sealed but not eliminated — would be preferred by score without the sealed check.
        state.table.goals.find(g => g.slotIndex === 2)!.sealed = true;
        state.scores[0] = 3;
        state.scores[2] = 0;

        const own = state.table.goals.find(g => g.slotIndex === 1)!;
        const target = pickShotTarget(state, 1, own, true);
        const goal0 = state.table.goals.find(g => g.slotIndex === 0)!;
        expect(target.x).toBe(goal0.midX);
        expect(target.y).toBe(goal0.midY);
    });
});

describe('processWebHockeyAI + moveMallet', () => {
    it('hard AI imparts puck velocity when charging through', () => {
        const state = createInitialState(
            'ai-hit',
            [
                { slotIndex: 0, name: 'Human', color: getPlayerColor(0), isAI: false },
                { slotIndex: 1, name: 'Bot', color: getPlayerColor(1), isAI: true, difficulty: 'hard' }
            ],
            { tableSize: 2, scoreTo: 7 }
        );
        state.phase = 'playing';
        const bot = state.mallets[1]!;
        const goal = state.table.goals.find(g => g.slotIndex === 1)!;
        // Puck just in front of bot along clear-away axis; bot behind puck.
        state.puck.x = 0;
        state.puck.y = 0;
        state.puck.vx = 0;
        state.puck.vy = 0;
        bot.x = goal.midX * 0.35;
        bot.y = goal.midY * 0.35;

        let hit = false;
        for (let i = 0; i < 45; i++) {
            processWebHockeyAI(state);
            if (Math.hypot(state.puck.vx, state.puck.vy) > 50) {
                hit = true;
                break;
            }
        }
        expect(hit).toBe(true);
    });
});
