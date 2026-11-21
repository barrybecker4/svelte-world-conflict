import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandController } from '#lib/client/input/CommandController.js';
import {
    FakeCanvas,
    dispatch,
    installControllerTestEnv,
    makeRenderer
} from '#lib/client/input/testing/testHarness.js';
import type { WarfrontAction } from '#lib/game/actions/types.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { validatePlacement } from '#lib/game/simulation/map/placement.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

describe('CommandController placement feedback', () => {
    let state: WarfrontState;
    let win: EventTarget;
    let canvas: FakeCanvas;
    let submitted: WarfrontAction[];
    let notices: Array<{ message: string; kind: 'error' | 'info' }>;
    let controller: CommandController;

    beforeEach(() => {
        win = installControllerTestEnv();
        state = makeTestState(2);
        state.phase = 'playing';
        canvas = new FakeCanvas();
        submitted = [];
        notices = [];
        controller = new CommandController(makeRenderer(canvas), {
            getState: () => state,
            getVision: () => null,
            getLocalSlot: () => 0,
            canCommand: () => true,
            submit: action => submitted.push(action),
            onSelectionChange: () => {},
            onNotice: (message, kind) => notices.push({ message, kind })
        });
    });

    afterEach(() => {
        controller?.destroy();
        vi.restoreAllMocks();
    });

    function placeAt(x: number, y: number): void {
        dispatch(win, 'pointermove', { button: 0, clientX: x, clientY: y });
        dispatch(canvas, 'pointerdown', { button: 0, clientX: x, clientY: y });
        dispatch(win, 'pointerup', { button: 0, clientX: x, clientY: y });
    }

    function validSpot(): { x: number; y: number } {
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        for (let x = hq.x + 80; x < hq.x + 500; x += 20) {
            for (let y = hq.y - 120; y < hq.y + 120; y += 20) {
                if (validatePlacement(state, 'powerPlant', x, y).ok) return { x, y };
            }
        }
        throw new Error('no spot');
    }

    it('explains a rejected placement and stays in placing mode', () => {
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        controller.startPlacing('powerPlant');
        placeAt(hq.x, hq.y);

        expect(submitted).toHaveLength(0);
        expect(notices).toHaveLength(1);
        expect(notices[0]).toMatchObject({ kind: 'error', message: expect.stringMatching(/blocked/i) });
        expect(controller.mode.kind).toBe('placing');
    });

    it('warns when a non-queued placement replaces queued builds', () => {
        const engineer = Object.values(state.units).find(u => u.owner === 0 && u.type === 'engineer')!;
        engineer.orders = [
            { kind: 'build', x: 1, y: 1, targetId: 's_a' },
            { kind: 'build', x: 2, y: 2, targetId: 's_b' }
        ];
        controller.selection = new Set([engineer.id]);
        const spot = validSpot();
        controller.startPlacing('powerPlant');
        placeAt(spot.x, spot.y);

        expect(submitted).toHaveLength(1);
        expect(notices).toHaveLength(1);
        expect(notices[0]!.kind).toBe('info');
        expect(notices[0]!.message).toContain('Replaced 2 queued builds');
    });

    it('stays quiet for a normal placement', () => {
        const spot = validSpot();
        controller.startPlacing('powerPlant');
        placeAt(spot.x, spot.y);

        expect(submitted).toHaveLength(1);
        expect(notices).toHaveLength(0);
    });
});
