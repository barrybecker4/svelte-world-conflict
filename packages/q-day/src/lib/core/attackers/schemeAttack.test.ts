import { describe, expect, it } from 'vitest';
import { DEFAULT_TOY_DIAL, type SchemeId } from '../types';
import { buildSchemeAttack, type AttackBotId } from './schemeAttack';

const SCHEMES: SchemeId[] = ['schnorr', 'slh-dsa', 'shrincs', 'ml-dsa', 'falcon'];
const BOTS: AttackBotId[] = ['shor', 'grover', 'reuse', 'lattice', 'brute', 'averaging'];

function forged(bot: AttackBotId, schemeId: SchemeId, rejectionEnabled = false, dial = DEFAULT_TOY_DIAL) {
    return buildSchemeAttack({ bot, schemeId, dial, rejectionEnabled }).forged;
}

describe('scheme-aware attacks', () => {
    it('changes outcomes with the target scheme', () => {
        expect(forged('shor', 'schnorr')).toBe(true);
        expect(forged('shor', 'slh-dsa')).toBe(false);
        expect(forged('shor', 'ml-dsa')).toBe(false);

        expect(forged('grover', 'slh-dsa')).toBe(true);
        expect(forged('grover', 'shrincs')).toBe(true);
        expect(forged('grover', 'schnorr')).toBe(false);
        expect(forged('grover', 'falcon')).toBe(false);

        expect(forged('reuse', 'slh-dsa')).toBe(true);
        expect(forged('reuse', 'shrincs')).toBe(true);
        expect(forged('reuse', 'schnorr')).toBe(false);
        expect(forged('reuse', 'ml-dsa')).toBe(false);

        expect(forged('lattice', 'ml-dsa')).toBe(true);
        expect(forged('lattice', 'falcon')).toBe(true);
        expect(forged('lattice', 'schnorr')).toBe(false);
        expect(forged('lattice', 'slh-dsa')).toBe(false);

        expect(forged('brute', 'slh-dsa')).toBe(true);
        expect(forged('brute', 'schnorr')).toBe(true);
        expect(forged('brute', 'falcon')).toBe(false);

        expect(forged('averaging', 'ml-dsa', false)).toBe(true);
        expect(forged('averaging', 'ml-dsa', true)).toBe(false);
        expect(forged('averaging', 'falcon')).toBe(false);
        expect(forged('averaging', 'schnorr')).toBe(false);
    });

    it('blocks lattice reduction above dimension 2', () => {
        const dial = {
            ...DEFAULT_TOY_DIAL,
            lattice: { ...DEFAULT_TOY_DIAL.lattice, dimension: 6 }
        };
        expect(forged('lattice', 'falcon', false, dial)).toBe(false);
        expect(forged('lattice', 'ml-dsa', false, dial)).toBe(false);
    });

    it('records calculation frames for every scheme and bot', () => {
        for (const schemeId of SCHEMES) {
            for (const bot of BOTS) {
                const trace = buildSchemeAttack({ bot, schemeId });
                expect(trace.frames.length).toBeGreaterThan(0);
                expect(trace.frames.at(-1)?.progress).toBe(1);
                expect(trace.summary.length).toBeGreaterThan(0);
            }
        }
    });
});
