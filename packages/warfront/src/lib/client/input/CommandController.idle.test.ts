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

function firstUnit(state: WarfrontState, owner: number) {
    return Object.values(state.units).find(u => u.owner === owner)!;
}

describe('CommandController selectNextIdleEngineer', () => {
    let state: WarfrontState;
    let canvas: FakeCanvas;
    let win: EventTarget;
    let controller: CommandController;
    let renderer: ReturnType<typeof makeRenderer>;

    beforeEach(() => {
        win = installControllerTestEnv();

        state = makeTestState(2);
        state.phase = 'playing';
        canvas = new FakeCanvas();
        renderer = makeRenderer(canvas);
        controller = new CommandController(renderer, {
            getState: () => state,
            getVision: () => null,
            getLocalSlot: () => 0,
            canCommand: () => true,
            submit: () => {},
            onSelectionChange: () => {}
        });
    });

    afterEach(() => {
        controller?.destroy();
        vi.restoreAllMocks();
    });

    function ownEngineers() {
        return Object.values(state.units)
            .filter(u => u.owner === 0 && u.type === 'engineer')
            .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    }

    it('selects the first idle engineer and centers the camera when it is off-screen', () => {
        const engineers = ownEngineers();
        expect(engineers.length).toBeGreaterThanOrEqual(2);
        engineers[0]!.x = 1500;
        engineers[0]!.y = 1200;

        const ok = controller.selectNextIdleEngineer();
        expect(ok).toBe(true);
        expect([...controller.selection]).toEqual([engineers[0]!.id]);
        expect(renderer.camera.x).toBe(1500);
        expect(renderer.camera.y).toBe(1200);
    });

    it('does not move the camera when the idle engineer is already well in view', () => {
        const engineers = ownEngineers();
        engineers[0]!.x = 380;
        engineers[0]!.y = 320;

        expect(controller.selectNextIdleEngineer()).toBe(true);
        expect([...controller.selection]).toEqual([engineers[0]!.id]);
        expect(renderer.camera.x).toBe(400);
        expect(renderer.camera.y).toBe(300);
    });

    it('does not re-pick an engineer that was just ordered but still looks idle locally', () => {
        const engineers = ownEngineers();
        expect(engineers.length).toBeGreaterThanOrEqual(2);
        expect(controller.selectNextIdleEngineer()).toBe(true);
        expect([...controller.selection]).toEqual([engineers[0]!.id]);
        // Order submitted, server echo not yet applied: engineer 0 still has no orders.
        expect(controller.selectNextIdleEngineer()).toBe(true);
        expect([...controller.selection]).toEqual([engineers[1]!.id]);
    });

    it('skips an engineer walking to a build until the server echoes its order', () => {
        const engineers = ownEngineers();
        const submitted: WarfrontAction[] = [];
        controller.destroy();
        controller = new CommandController(renderer, {
            getState: () => state,
            getVision: () => null,
            getLocalSlot: () => 0,
            canCommand: () => true,
            submit: a => submitted.push(a),
            onSelectionChange: () => {}
        });
        for (const e of engineers.slice(1)) e.orders = [{ kind: 'move', x: 1, y: 1 }];

        controller.selectNextIdleEngineer();
        expect([...controller.selection]).toEqual([engineers[0]!.id]);
        controller.minimapCommandAt(900, 900, { attackMove: false, queue: false });
        expect(submitted).toHaveLength(1);

        // Echo not applied yet: the only "idle" engineer is the one just ordered.
        controller.selection = new Set();
        expect(controller.selectNextIdleEngineer()).toBe(false);
        expect(controller.selection.size).toBe(0);

        // Echo arrives, then the order finishes: idle again.
        engineers[0]!.orders = [{ kind: 'build', x: 900, y: 900 }];
        expect(controller.pendingOrderIds().size).toBe(0);
        engineers[0]!.orders = [];
        expect(controller.selectNextIdleEngineer()).toBe(true);
    });

    it('stops hiding a pending engineer after the echo timeout', () => {
        const engineers = ownEngineers();
        const now = vi.spyOn(Date, 'now').mockReturnValue(1000);
        controller.selection = new Set([engineers[0]!.id]);
        controller.minimapCommandAt(900, 900, { attackMove: false, queue: false });
        expect(controller.pendingOrderIds().has(engineers[0]!.id)).toBe(true);
        now.mockReturnValue(1000 + 60_000);
        expect(controller.pendingOrderIds().has(engineers[0]!.id)).toBe(false);
    });

    it('selects all idle engineers at once, skipping busy ones', () => {
        const engineers = ownEngineers();
        engineers[0]!.orders = [{ kind: 'move', x: 1, y: 1 }];
        expect(controller.selectAllIdleEngineers()).toBe(true);
        expect([...controller.selection].sort()).toEqual(engineers.slice(1).map(e => e.id));
    });

    it('Shift+E selects all idle engineers', () => {
        const engineers = ownEngineers();
        const ev = new Event('keydown', { bubbles: true, cancelable: true }) as KeyboardEvent;
        Object.defineProperty(ev, 'key', { value: 'E' });
        Object.defineProperty(ev, 'shiftKey', { value: true });
        Object.defineProperty(ev, 'target', { value: canvas });
        win.dispatchEvent(ev);
        expect(controller.selection.size).toBe(engineers.length);
    });

    it('continues the cycle after the selection is cleared', () => {
        const engineers = ownEngineers();
        expect(engineers.length).toBeGreaterThanOrEqual(3);
        controller.selectNextIdleEngineer();
        controller.selectNextIdleEngineer();
        controller.selection = new Set();
        expect(controller.selectNextIdleEngineer()).toBe(true);
        expect([...controller.selection]).toEqual([engineers[2]!.id]);
    });

    it('skips busy engineers when cycling', () => {
        const engineers = ownEngineers();
        expect(engineers.length).toBeGreaterThanOrEqual(2);
        engineers[0]!.orders = [{ kind: 'move', x: 10, y: 10 }];

        const ok = controller.selectNextIdleEngineer();
        expect(ok).toBe(true);
        expect([...controller.selection]).toEqual([engineers[1]!.id]);
    });

    it('cycles to the next idle engineer and wraps around', () => {
        const engineers = ownEngineers();
        expect(engineers.length).toBeGreaterThanOrEqual(2);

        expect(controller.selectNextIdleEngineer()).toBe(true);
        expect([...controller.selection]).toEqual([engineers[0]!.id]);

        expect(controller.selectNextIdleEngineer()).toBe(true);
        expect([...controller.selection]).toEqual([engineers[1]!.id]);

        for (let i = 2; i < engineers.length; i++) {
            expect(controller.selectNextIdleEngineer()).toBe(true);
            expect([...controller.selection]).toEqual([engineers[i]!.id]);
        }

        expect(controller.selectNextIdleEngineer()).toBe(true);
        expect([...controller.selection]).toEqual([engineers[0]!.id]);
    });

    it('returns false when no engineers are idle', () => {
        for (const engineer of ownEngineers()) {
            engineer.orders = [{ kind: 'move', x: 1, y: 1 }];
        }
        const before = new Set(controller.selection);
        expect(controller.selectNextIdleEngineer()).toBe(false);
        expect(controller.selection).toEqual(before);
    });

    it('E key selects the next idle engineer', () => {
        const engineers = ownEngineers();
        const ev = new Event('keydown', { bubbles: true, cancelable: true }) as KeyboardEvent;
        Object.defineProperty(ev, 'key', { value: 'e' });
        Object.defineProperty(ev, 'target', { value: canvas });
        win.dispatchEvent(ev);
        expect([...controller.selection]).toEqual([engineers[0]!.id]);
    });
});


describe('CommandController selectNextIdleFactory', () => {
    let state: WarfrontState;
    let canvas: FakeCanvas;
    let win: EventTarget;
    let controller: CommandController;
    let renderer: ReturnType<typeof makeRenderer>;

    beforeEach(() => {
        win = installControllerTestEnv();

        state = makeTestState(2);
        state.phase = 'playing';
        canvas = new FakeCanvas();
        renderer = makeRenderer(canvas);
        controller = new CommandController(renderer, {
            getState: () => state,
            getVision: () => null,
            getLocalSlot: () => 0,
            canCommand: () => true,
            submit: () => {},
            onSelectionChange: () => {}
        });
    });

    afterEach(() => {
        controller?.destroy();
        vi.restoreAllMocks();
    });

    function addFactory(id: string, x: number, y: number): void {
        state.structures[id] = {
            id,
            owner: 0,
            type: 'factory',
            x,
            y,
            hp: 900,
            buildProgress: 1,
            buildQueue: [],
            production: null,
            autoBuild: [],
            rallyX: null,
            rallyY: null,
            mineId: null,
            targetId: null,
            fireCooldown: 0,
            scanCooldown: 0,
            holdFire: false,
            heading: 0,
            blockedCells: [],
            shieldPool: 0,
            shieldQuietTicks: 0
        };
    }

    function ownIdleFactories() {
        return Object.values(state.structures)
            .filter(
                s =>
                    s.owner === 0 &&
                    (s.type === 'hq' || s.type === 'factory') &&
                    s.buildProgress >= 1 &&
                    s.production === null &&
                    s.buildQueue.length === 0
            )
            .sort((a, b) => {
                const ka = `${a.type === 'hq' ? 1 : 0}:${a.id}`;
                const kb = `${b.type === 'hq' ? 1 : 0}:${b.id}`;
                return ka < kb ? -1 : ka > kb ? 1 : 0;
            });
    }

    it('picks a Land Factory before the Command Nexus', () => {
        addFactory('s_zzzz_factory', 100, 100);
        const hq = Object.values(state.structures).find(s => s.owner === 0 && s.type === 'hq')!;
        expect(hq.id < 's_zzzz_factory').toBe(true);

        expect(controller.selectNextIdleFactory()).toBe(true);
        expect([...controller.selection]).toEqual(['s_zzzz_factory']);
        expect(controller.selectNextIdleFactory()).toBe(true);
        expect([...controller.selection]).toEqual([hq.id]);
        expect(controller.selectNextIdleFactory()).toBe(true);
        expect([...controller.selection]).toEqual(['s_zzzz_factory']);
    });

    it('selects the first idle factory and centers the camera when it is off-screen', () => {
        const factories = ownIdleFactories();
        expect(factories.length).toBeGreaterThanOrEqual(1);
        factories[0]!.x = 1333;
        factories[0]!.y = 1444;

        const ok = controller.selectNextIdleFactory();
        expect(ok).toBe(true);
        expect([...controller.selection]).toEqual([factories[0]!.id]);
        expect(renderer.camera.x).toBe(1333);
        expect(renderer.camera.y).toBe(1444);
    });

    it('skips busy factories when cycling', () => {
        addFactory('s-factory-a', 100, 100);
        addFactory('s-factory-b', 200, 200);
        const factories = ownIdleFactories();
        expect(factories.length).toBeGreaterThanOrEqual(2);
        factories[0]!.buildQueue = ['tank'];

        const ok = controller.selectNextIdleFactory();
        expect(ok).toBe(true);
        expect([...controller.selection]).toEqual([factories[1]!.id]);
    });

    it('cycles to the next idle factory and wraps around', () => {
        addFactory('s-factory-a', 100, 100);
        const factories = ownIdleFactories();
        expect(factories.length).toBeGreaterThanOrEqual(2);

        expect(controller.selectNextIdleFactory()).toBe(true);
        expect([...controller.selection]).toEqual([factories[0]!.id]);

        expect(controller.selectNextIdleFactory()).toBe(true);
        expect([...controller.selection]).toEqual([factories[1]!.id]);

        for (let i = 2; i < factories.length; i++) {
            expect(controller.selectNextIdleFactory()).toBe(true);
            expect([...controller.selection]).toEqual([factories[i]!.id]);
        }

        expect(controller.selectNextIdleFactory()).toBe(true);
        expect([...controller.selection]).toEqual([factories[0]!.id]);
    });

    it('returns false when no factories are idle', () => {
        for (const factory of ownIdleFactories()) {
            factory.production = { unitType: 'tank', progress: 0.1 };
        }
        const before = new Set(controller.selection);
        expect(controller.selectNextIdleFactory()).toBe(false);
        expect(controller.selection).toEqual(before);
    });

    it('skips incomplete factories', () => {
        for (const factory of ownIdleFactories()) {
            factory.production = { unitType: 'engineer', progress: 0.5 };
        }
        addFactory('s-factory-building', 150, 150);
        state.structures['s-factory-building']!.buildProgress = 0.4;

        expect(controller.selectNextIdleFactory()).toBe(false);
    });
});

