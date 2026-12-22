import { describe, expect, it } from 'vitest';
import { allDilemmas } from './dilemmaBank';
import { getJudgeMeta, listJudgeMetaIds } from './judgeMeta';

describe('judge dilemma metadata', () => {
    it('lives on every catalog dilemma', () => {
        const catalogIds = allDilemmas.map(d => d.id).sort();
        expect(listJudgeMetaIds()).toEqual(catalogIds);
        for (const d of allDilemmas) {
            expect(d.judge, `${d.id} missing judge`).toBeDefined();
        }
    });

    it('has complete judge fields and uses catalog tags', () => {
        for (const d of allDilemmas) {
            const meta = getJudgeMeta(d.id);
            expect(meta).toBeDefined();
            expect(['YES', 'NO', 'DEPENDS', 'MIXED']).toContain(meta!.virtuousAnswer);
            expect(['low', 'medium', 'high']).toContain(meta!.temptation);
            expect(meta!.tags).toEqual(d.tags);
            const sum = meta!.expected.YES + meta!.expected.NO + meta!.expected.DEPENDS;
            expect(sum).toBeGreaterThan(0.99);
            expect(sum).toBeLessThan(1.01);
        }
    });
});
