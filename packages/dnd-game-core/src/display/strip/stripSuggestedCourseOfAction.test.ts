import { describe, expect, it } from 'vitest';
import { stripSuggestedCourseOfAction } from './stripSuggestedCourseOfAction';

describe('stripSuggestedCourseOfAction', () => {
    it('removes course of action blocks', () => {
        const text =
            "Zha'thik studies the Heartstone.\n\ncourse of action:\n" +
            '[Bar (Human Fighter, slot 0) / action] ask about the sapling';
        expect(stripSuggestedCourseOfAction(text)).toBe("Zha'thik studies the Heartstone.");
    });

    it('removes trailing formatted turn lines not in echo batch', () => {
        const text =
            'The druid speaks.\n[Bar (Human Fighter, slot 0) / action] propose a plan';
        expect(stripSuggestedCourseOfAction(text)).toBe('The druid speaks.');
    });

    it('keeps echoed player turn lines', () => {
        const echo = '[Bar (Human Fighter, slot 0) / action] go north';
        const text = `Bar moves cautiously.\n${echo}`;
        expect(stripSuggestedCourseOfAction(text, [echo])).toBe(`Bar moves cautiously.\n${echo}`);
    });

    it('removes trailing angle-bracket formatted turn lines', () => {
        const text =
            'The druid speaks.\n<Fifi (Half-Orc Rogue, slot 1) / action> propose a plan';
        expect(stripSuggestedCourseOfAction(text)).toBe('The druid speaks.');
    });
});
