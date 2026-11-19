import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state/WebHockeyStateFactory.js';
import { processWebHockeyAI } from '#lib/game/ai/WebHockeyAI.js';
import { malletHomePosition } from '#lib/game/table/buildTable.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { simulateTick } from '#lib/game/simulation/tick.js';

function meanStepLength(path: { x: number; y: number }[]): number {
    if (path.length < 2) return 0;
    let sum = 0;
    for (let i = 1; i < path.length; i++) {
        const a = path[i - 1]!;
        const b = path[i]!;
        sum += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return sum / (path.length - 1);
}

describe('WebHockeyAI calm waiting', () => {
    it('settles with near-zero jitter when the puck is far away', () => {
        const state = createInitialState('ai-calm', [
            { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'Bot', color: '#0f0', isAI: true, difficulty: 'easy' }
        ]);
        state.phase = 'playing';

        const oppGoal = state.table.goals.find(g => g.slotIndex === 0)!;
        // Park the puck deep in the opponent's end so seat 1 is waiting.
        state.puck.x = oppGoal.midX - oppGoal.outwardX * 80;
        state.puck.y = oppGoal.midY - oppGoal.outwardY * 80;
        state.puck.vx = 0;
        state.puck.vy = 0;

        const bot = state.mallets[1]!;
        const home = malletHomePosition(state.table, 1, WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);
        bot.x = home.x;
        bot.y = home.y;

        // Warm up to the ready stance, then measure idle jitter.
        for (let i = 0; i < 90; i++) {
            processWebHockeyAI(state);
            state.tick++;
        }

        const path: { x: number; y: number }[] = [];
        for (let i = 0; i < 60; i++) {
            processWebHockeyAI(state);
            state.tick++;
            path.push({ x: bot.x, y: bot.y });
        }

        expect(meanStepLength(path)).toBeLessThan(0.5);
        expect(Math.hypot(bot.vx, bot.vy)).toBeLessThan(5);
    });

    it('stays calm while a far puck oscillates laterally', () => {
        // Old ready stance tracked far puck sideways at 20%, so idle mallets
        // slid continuously and looked jittery during play in the other end.
        const state = createInitialState(
            'ai-calm-osc',
            [
                { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
                { slotIndex: 1, name: 'Bot', color: '#0f0', isAI: true, difficulty: 'medium' }
            ],
            { tableSize: 2 }
        );
        state.phase = 'playing';

        const bot = state.mallets[1]!;
        const home = malletHomePosition(state.table, 1, WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);
        bot.x = home.x;
        bot.y = home.y;
        bot.vx = 0;
        bot.vy = 0;

        state.puck.x = 0;
        state.puck.y = 250;
        state.puck.vx = 220;
        state.puck.vy = 0;

        for (let i = 0; i < 45; i++) {
            processWebHockeyAI(state);
            state.tick++;
        }

        const path: { x: number; y: number }[] = [];
        for (let i = 0; i < 120; i++) {
            if (Math.abs(state.puck.x) > 150) state.puck.vx *= -1;
            processWebHockeyAI(state);
            state.tick++;
            state.puck.x += state.puck.vx * (WEB_HOCKEY_CONSTANTS.TICK_MS / 1000);
            path.push({ x: bot.x, y: bot.y });
        }

        expect(meanStepLength(path)).toBeLessThan(0.15);
        expect(Math.hypot(bot.x - home.x, bot.y - home.y)).toBeLessThan(
            WEB_HOCKEY_CONSTANTS.MALLET_RADIUS * 0.5
        );
        expect(Math.hypot(bot.vx, bot.vy)).toBeLessThan(5);
    });

    it('does not reverse wildly while lined up on a stationary puck', () => {
        // Per-tick noise + strike/behind mode flipping made near-puck hover tremble.
        const state = createInitialState(
            'ai-near-hover',
            [
                { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
                { slotIndex: 1, name: 'Bot', color: '#0f0', isAI: true, difficulty: 'easy' }
            ],
            { tableSize: 2 }
        );
        state.phase = 'playing';

        const own = state.table.goals.find(g => g.slotIndex === 1)!;
        const home = malletHomePosition(state.table, 1, WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);
        const bot = state.mallets[1]!;

        state.puck.x = 0;
        state.puck.y = home.y - own.outwardY * 90;
        state.puck.vx = 0;
        state.puck.vy = 0;
        bot.x = state.puck.x;
        bot.y = state.puck.y + own.outwardY * 55;
        bot.vx = 0;
        bot.vy = 0;

        const path: { x: number; y: number }[] = [];
        for (let i = 0; i < 90; i++) {
            processWebHockeyAI(state);
            state.tick++;
            path.push({ x: bot.x, y: bot.y });
        }

        let reverses = 0;
        for (let i = 2; i < path.length; i++) {
            const pdx = path[i - 1]!.x - path[i - 2]!.x;
            const pdy = path[i - 1]!.y - path[i - 2]!.y;
            const dx = path[i]!.x - path[i - 1]!.x;
            const dy = path[i]!.y - path[i - 1]!.y;
            const a = Math.hypot(pdx, pdy);
            const b = Math.hypot(dx, dy);
            if (a > 0.05 && b > 0.05 && (pdx * dx + pdy * dy) / (a * b) < 0.2) reverses++;
        }

        expect(reverses).toBeLessThan(4);
        expect(meanStepLength(path.slice(20))).toBeLessThan(4);
    });

    it('still moves toward a nearby puck', () => {
        const state = createInitialState('ai-engage', [
            { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'Bot', color: '#0f0', isAI: true, difficulty: 'medium' }
        ]);
        state.phase = 'playing';

        const bot = state.mallets[1]!;
        const home = malletHomePosition(state.table, 1, WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);
        bot.x = home.x;
        bot.y = home.y;

        state.puck.x = home.x - state.table.goals[1]!.outwardX * 60;
        state.puck.y = home.y - state.table.goals[1]!.outwardY * 60;
        state.puck.vx = 0;
        state.puck.vy = 0;

        const startDist = Math.hypot(state.puck.x - bot.x, state.puck.y - bot.y);
        let minDist = startDist;
        for (let i = 0; i < 20; i++) {
            processWebHockeyAI(state);
            state.tick++;
            minDist = Math.min(minDist, Math.hypot(state.puck.x - bot.x, state.puck.y - bot.y));
        }

        // May charge through past the puck; at some point it must close in.
        expect(minDist).toBeLessThan(startDist * 0.75);
    });
});

describe('WebHockeyAI strike-through', () => {
    it('charges through a puck sitting on the strike side instead of parking behind it', () => {
        // Repro: AI between own goal and a stationary puck — old logic aimed at a
        // standoff point and jittered forever without hitting forward.
        const state = createInitialState(
            'ai-strike-through',
            [
                { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
                { slotIndex: 1, name: 'Bot', color: '#0f0', isAI: true, difficulty: 'hard' }
            ],
            { tableSize: 2 }
        );
        state.phase = 'playing';

        const own = state.table.goals.find(g => g.slotIndex === 1)!;
        const bot = state.mallets[1]!;
        const home = malletHomePosition(state.table, 1, WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);

        state.puck.x = 0;
        state.puck.y = home.y - own.outwardY * 90;
        state.puck.vx = 0;
        state.puck.vy = 0;

        bot.x = state.puck.x;
        bot.y = state.puck.y + own.outwardY * 55; // toward own goal from puck
        bot.vx = 0;
        bot.vy = 0;

        const puckStartY = state.puck.y;
        for (let i = 0; i < 45; i++) {
            processWebHockeyAI(state);
            simulateTick(state);
            if (state.phase !== 'playing') break;
        }

        // Puck should be driven toward the opponent ( +Y for the top seat ).
        expect(state.puck.y).toBeGreaterThan(puckStartY + WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);
        expect(Math.hypot(state.puck.vx, state.puck.vy)).toBeGreaterThan(40);
    });

    it('circles out when sitting directly in front of the puck', () => {
        // Slightly-in-front used to count as "strike side" (along <= puck radius),
        // so the bot either retreated further forward or pathing through the puck.
        const state = createInitialState(
            'ai-in-front',
            [
                { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
                { slotIndex: 1, name: 'Bot', color: '#0f0', isAI: true, difficulty: 'hard' }
            ],
            { tableSize: 2 }
        );
        state.phase = 'playing';

        const own = state.table.goals.find(g => g.slotIndex === 1)!;
        const opp = state.table.goals.find(g => g.slotIndex === 0)!;
        const bot = state.mallets[1]!;
        const home = malletHomePosition(state.table, 1, WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);

        state.puck.x = 0;
        state.puck.y = home.y - own.outwardY * 70;
        state.puck.vx = 0;
        state.puck.vy = 0;
        // Directly in front, just outside contact — classic refuse-to-hit pose.
        bot.x = state.puck.x;
        bot.y = state.puck.y + 45;
        bot.vx = 0;
        bot.vy = 0;

        let reachedStrikeSide = false;
        const puckStartY = state.puck.y;
        for (let i = 0; i < 100; i++) {
            processWebHockeyAI(state);
            const dx = opp.midX - state.puck.x;
            const dy = opp.midY - state.puck.y;
            const len = Math.hypot(dx, dy) || 1;
            const along = ((bot.x - state.puck.x) * dx + (bot.y - state.puck.y) * dy) / len;
            if (along <= 0) reachedStrikeSide = true;
            simulateTick(state);
            if (state.phase !== 'playing') break;
        }

        expect(reachedStrikeSide).toBe(true);
        expect(state.puck.y).toBeGreaterThan(puckStartY + WEB_HOCKEY_CONSTANTS.PUCK_RADIUS);
    });
});

describe('WebHockeyAI corner pin escape', () => {
    it('closes on a wall-wedged puck instead of abandoning the pin', () => {
        // Hard AI at top (seat 1); puck wedged in the upper-left corner with the
        // mallet on the opponent side — classic "puck behind the AI" stall.
        // Getting wall-side of the puck is impossible (mallet radius > puck radius),
        // so the bot must close on the puck and let separation knock it free.
        const state = createInitialState(
            'ai-corner-pin',
            [
                { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
                { slotIndex: 1, name: 'Bot', color: '#0f0', isAI: true, difficulty: 'hard' }
            ],
            { tableSize: 2 }
        );
        state.phase = 'playing';

        const bot = state.mallets[1]!;

        const inset = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS + 4;
        state.puck.x = -WEB_HOCKEY_CONSTANTS.RECT_WIDTH / 2 + inset;
        state.puck.y = -WEB_HOCKEY_CONSTANTS.RECT_HEIGHT / 2 + inset;
        state.puck.vx = 0;
        state.puck.vy = 0;

        bot.x = state.puck.x + 45;
        bot.y = state.puck.y + 50;
        bot.vx = 0;
        bot.vy = 0;

        const startDist = Math.hypot(state.puck.x - bot.x, state.puck.y - bot.y);
        let minDist = startDist;
        for (let i = 0; i < 40; i++) {
            processWebHockeyAI(state);
            minDist = Math.min(minDist, Math.hypot(state.puck.x - bot.x, state.puck.y - bot.y));
        }

        // Sweep contact can knock the puck free — require a close approach, not a final pose.
        expect(minDist).toBeLessThan(startDist * 0.75);
    });

    it('clears a corner pin when AI and physics run together', () => {
        const state = createInitialState(
            'ai-corner-clear',
            [
                { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
                { slotIndex: 1, name: 'Bot', color: '#0f0', isAI: true, difficulty: 'hard' }
            ],
            { tableSize: 2 }
        );
        state.phase = 'playing';

        const bot = state.mallets[1]!;
        const inset = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS + 4;
        const cornerX = -WEB_HOCKEY_CONSTANTS.RECT_WIDTH / 2 + inset;
        const cornerY = -WEB_HOCKEY_CONSTANTS.RECT_HEIGHT / 2 + inset;
        state.puck.x = cornerX;
        state.puck.y = cornerY;
        state.puck.vx = 0;
        state.puck.vy = 0;
        bot.x = cornerX + 40;
        bot.y = cornerY + 45;
        bot.vx = 0;
        bot.vy = 0;

        for (let i = 0; i < 120; i++) {
            processWebHockeyAI(state);
            simulateTick(state);
            if (state.phase !== 'playing') break;
        }

        const distFromCorner = Math.hypot(state.puck.x - cornerX, state.puck.y - cornerY);
        expect(distFromCorner).toBeGreaterThan(WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);
    });

    it('circles behind a side-wall puck instead of parking on the wrong side', () => {
        // Puck on left wall; hard AI below-right of it (wrong side for a shot to the
        // bottom goal). Old flank aimed with a pullback toward the opponent, which
        // created a stable wrong-side attractor — jitter forever, never hit.
        const state = createInitialState(
            'ai-side-wall',
            [
                { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
                { slotIndex: 1, name: 'Bot', color: '#0f0', isAI: true, difficulty: 'hard' }
            ],
            { tableSize: 2 }
        );
        state.phase = 'playing';

        const own = state.table.goals.find(g => g.slotIndex === 1)!;
        const bot = state.mallets[1]!;
        const home = malletHomePosition(state.table, 1, WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);

        state.puck.x = -WEB_HOCKEY_CONSTANTS.RECT_WIDTH / 2 + WEB_HOCKEY_CONSTANTS.PUCK_RADIUS + 2;
        state.puck.y = home.y - own.outwardY * 100;
        state.puck.vx = 0;
        state.puck.vy = 0;
        bot.x = state.puck.x + 35;
        bot.y = state.puck.y + 50;
        bot.vx = 0;
        bot.vy = 0;

        const puckStartY = state.puck.y;
        for (let i = 0; i < 90; i++) {
            processWebHockeyAI(state);
            simulateTick(state);
            if (state.phase !== 'playing') break;
        }

        expect(state.puck.y).toBeGreaterThan(puckStartY + WEB_HOCKEY_CONSTANTS.PUCK_RADIUS);
        expect(Math.hypot(state.puck.vx, state.puck.vy)).toBeGreaterThan(30);
    });
});

describe('WebHockeyAI own-zone engagement', () => {
    it('easy AI leaves home to contest a faceoff drift in its half', () => {
        // After faceoff the puck can stop beyond ENGAGE_FAR from home. Old engage=0
        // left easy AI parked at ready stance forever — rally dead.
        const state = createInitialState(
            'ai-easy-own-zone',
            [
                { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
                { slotIndex: 1, name: 'Bot', color: '#0ff', isAI: true, difficulty: 'easy' }
            ],
            { tableSize: 2 }
        );
        state.phase = 'playing';

        const bot = state.mallets[1]!;
        const home = malletHomePosition(state.table, 1, WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);
        bot.x = home.x;
        bot.y = home.y;
        bot.vx = 0;
        bot.vy = 0;

        state.puck.x = 120;
        state.puck.y = -80;
        state.puck.vx = 10;
        state.puck.vy = -4;

        const startDist = Math.hypot(state.puck.x - bot.x, state.puck.y - bot.y);
        expect(startDist).toBeGreaterThan(WEB_HOCKEY_CONSTANTS.TABLE_RADIUS * 0.55);

        let minDist = startDist;
        for (let i = 0; i < 90; i++) {
            processWebHockeyAI(state);
            minDist = Math.min(minDist, Math.hypot(state.puck.x - bot.x, state.puck.y - bot.y));
            simulateTick(state);
            if (state.phase !== 'playing') break;
        }

        expect(minDist).toBeLessThan(startDist * 0.5);
        expect(Math.hypot(bot.x - home.x, bot.y - home.y)).toBeGreaterThan(
            WEB_HOCKEY_CONSTANTS.MALLET_RADIUS
        );
    });
});
