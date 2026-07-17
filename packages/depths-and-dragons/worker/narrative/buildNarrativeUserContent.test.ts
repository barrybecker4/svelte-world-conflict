import { describe, expect, it } from 'vitest';
import { buildNarrativeUserContent } from './buildNarrativeUserContent';
import type { NarrativeRequest } from './llm';

const baseReq: NarrativeRequest = {
    system: '',
    rules: [],
    lore: [],
    history: [],
    userBatch: [{ id: '1', t: 0, authorSlot: 0, kind: 'action', text: 'I attack' }],
    sheets: {}
};

describe('buildNarrativeUserContent', () => {
    it('includes SERVER ROLLS when resolvedRolls provided', () => {
        const content = buildNarrativeUserContent({
            ...baseReq,
            resolvedRolls: [
                {
                    id: 'r1',
                    label: 'Briana attack',
                    kind: 'attack',
                    natural: 14,
                    modifier: 5,
                    total: 19,
                    hit: true
                }
            ]
        });
        expect(content).toContain('SERVER ROLLS');
        expect(content).toContain('d20 14');
        expect(content).toContain('(hit)');
    });

    it('omits SERVER ROLLS when none resolved', () => {
        const content = buildNarrativeUserContent(baseReq);
        expect(content).not.toContain('SERVER ROLLS');
    });

    it('prepends combat scene authority before player turns', () => {
        const authority =
            'COMBAT SCENE AUTHORITY (overrides player-named enemy types and creatures in other rooms):\n- Party is in: Beast Pens (beast-pens)';
        const content = buildNarrativeUserContent({
            ...baseReq,
            combatSceneAuthority: authority
        });
        expect(content.indexOf('COMBAT SCENE AUTHORITY')).toBeLessThan(content.indexOf('PLAYER TURN(S)'));
        expect(content).toContain('Beast Pens');
    });

    it('prepends spatial lock before player turns for small models', () => {
        const lock =
            'SPATIAL LOCK for supply-hall (Supply Hall) — overrides any prior narration that invented exits:\n- Solid walls only (never doors, seams, ajar openings, or routes): east, north, west';
        const content = buildNarrativeUserContent({
            ...baseReq,
            spatialLock: lock
        });
        expect(content.indexOf('SPATIAL LOCK')).toBeLessThan(content.indexOf('PLAYER TURN(S)'));
        expect(content).toContain('Solid walls only');
        expect(content).toContain('east, north, west');
    });
});
