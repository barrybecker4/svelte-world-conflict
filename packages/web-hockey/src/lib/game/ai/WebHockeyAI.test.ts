import { describe, expect, it } from 'vitest';
import { createInitialState } from '$lib/game/state/WebHockeyStateFactory';
import { processWebHockeyAI } from '$lib/game/ai/WebHockeyAI';
import { malletHomePosition } from '$lib/game/table/geometry';
import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';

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
        for (let i = 0; i < 90; i++) processWebHockeyAI(state);

        const path: { x: number; y: number }[] = [];
        for (let i = 0; i < 60; i++) {
            processWebHockeyAI(state);
            path.push({ x: bot.x, y: bot.y });
        }

        expect(meanStepLength(path)).toBeLessThan(0.5);
        expect(Math.hypot(bot.vx, bot.vy)).toBeLessThan(5);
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
        for (let i = 0; i < 20; i++) processWebHockeyAI(state);
        const endDist = Math.hypot(state.puck.x - bot.x, state.puck.y - bot.y);

        expect(endDist).toBeLessThan(startDist * 0.75);
    });
});
