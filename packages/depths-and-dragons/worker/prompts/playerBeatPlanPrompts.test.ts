import { describe, it, expect } from 'vitest';
import { buildPlayerBeatPlanSystem } from './playerBeatPlanPrompts';

describe('buildPlayerBeatPlanSystem', () => {
    it('instructs that searching for exits does not move or open doors', () => {
        const system = buildPlayerBeatPlanSystem({ blueprintMode: true });
        expect(system).toContain('search, scan, listen, or look for exits');
        expect(system).toContain('do NOT emit doorStates');
        expect(system).toContain('it does not create, reveal, or open passages');
    });

    it('forbids doorStates on no-passage bearings', () => {
        const system = buildPlayerBeatPlanSystem({ blueprintMode: true });
        expect(system).toContain('Never emit doorStates for bearings listed under NO OPEN PASSAGE');
    });
});
