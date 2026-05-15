import { describe, expect, it } from 'vitest';
import {
    buildQuestionDeck,
    getQuestionById,
    getVariantGroup,
    listQuestionCountByDifficulty
} from './questionBank';
import raw from '../data/questions.json';
import rawVariants from '../data/questions-variants.json';
import type { FermiQuestion } from './types';

const all = [...(raw as FermiQuestion[]), ...(rawVariants as FermiQuestion[])];

describe('questionBank', () => {
    it('has unique question ids', () => {
        const ids = all.map(q => q.id);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('variant records reference a shared variantGroup and image', () => {
        for (const q of rawVariants as FermiQuestion[]) {
            expect(q.variantGroup).toBeTruthy();
            expect(q.image).toMatch(/^\/questions\/.+\.png$/);
        }
    });

    it('weights variant groups equally when building a deck', () => {
        const rng = (() => {
            let n = 0;
            return () => {
                n += 0.17;
                return n % 1;
            };
        })();

        const deck = buildQuestionDeck('easy', 30, rng);
        const groupHits = new Map<string, number>();
        for (const id of deck) {
            const q = getQuestionById(id)!;
            const g = getVariantGroup(q);
            groupHits.set(g, (groupHits.get(g) ?? 0) + 1);
        }

        const mcdHits = groupHits.get('mcd-revenue') ?? 0;
        const moonHits = groupHits.get('moon-distance-m') ?? 0;
        expect(mcdHits).toBeLessThanOrEqual(moonHits + 1);
        expect(moonHits).toBeLessThanOrEqual(mcdHits + 1);
    });

    it('picks among variants in a group across repeated slots', () => {
        const rng = (() => {
            let n = 0;
            return () => {
                n += 0.31;
                return n % 1;
            };
        })();
        const deck = buildQuestionDeck('easy', 20, rng);
        const mcdIds = new Set(
            deck.filter(id => getVariantGroup(getQuestionById(id)!) === 'mcd-revenue')
        );
        expect(mcdIds.size).toBeGreaterThan(1);
    });

    it('listQuestionCountByDifficulty counts variant groups not raw rows', () => {
        const counts = listQuestionCountByDifficulty();
        const easyRows = all.filter(q => q.difficulty === 'easy').length;
        expect(counts.easy).toBeLessThan(easyRows);
        expect(counts.easy).toBeGreaterThan(10);
    });
});
