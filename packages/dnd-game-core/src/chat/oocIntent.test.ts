import { describe, expect, it } from 'vitest';
import { parseOocIntent } from './oocIntent';

describe('parseOocIntent', () => {
    it('parses WWIK intent with skill and topic', () => {
        expect(parseOocIntent({ type: 'wwik', skill: 'History', topic: 'Heartstone cult' })).toEqual({
            type: 'wwik',
            skill: 'History',
            topic: 'Heartstone cult'
        });
    });

    it('normalizes skill casing', () => {
        expect(parseOocIntent({ type: 'wwik', skill: 'arcana' })).toEqual({
            type: 'wwik',
            skill: 'Arcana'
        });
    });

    it('drops blank topic', () => {
        expect(parseOocIntent({ type: 'wwik', skill: 'Religion', topic: '   ' })).toEqual({
            type: 'wwik',
            skill: 'Religion'
        });
    });

    it('rejects unknown skills', () => {
        expect(parseOocIntent({ type: 'wwik', skill: 'Athletics' })).toBeUndefined();
    });

    it('rejects malformed payloads', () => {
        expect(parseOocIntent(null)).toBeUndefined();
        expect(parseOocIntent({ type: 'other' })).toBeUndefined();
    });
});
