import { describe, expect, it } from 'vitest';
import { asMap, getById, hasId, keysOf, valuesOf } from '../mapOrRecord';

describe('mapOrRecord helpers', () => {
    it('valuesOf returns values from a Map', () => {
        const m = new Map([
            ['a', 1],
            ['b', 2]
        ]);
        expect(valuesOf(m)).toEqual([1, 2]);
    });

    it('valuesOf returns values from a Record', () => {
        expect(valuesOf({ a: 1, b: 2 })).toEqual([1, 2]);
    });

    it('valuesOf treats null/undefined as empty', () => {
        expect(valuesOf(null)).toEqual([]);
        expect(valuesOf(undefined)).toEqual([]);
    });

    it('keysOf returns string keys from either shape', () => {
        expect(keysOf(new Map([['a', 1]]))).toEqual(['a']);
        expect(keysOf({ b: 2 })).toEqual(['b']);
        expect(keysOf(undefined)).toEqual([]);
    });

    it('getById and hasId work for both shapes', () => {
        const m = new Map([['x', 'mapped']]);
        const r = { x: 'recorded' };
        expect(getById(m, 'x')).toBe('mapped');
        expect(getById(r, 'x')).toBe('recorded');
        expect(getById(m, 'y')).toBeUndefined();
        expect(hasId(m, 'x')).toBe(true);
        expect(hasId(r, 'y')).toBe(false);
    });

    it('asMap returns the same Map when input is already a Map', () => {
        const m = new Map([['a', 1]]);
        expect(asMap(m)).toBe(m);
    });

    it('asMap wraps a Record into a new Map', () => {
        const wrapped = asMap({ a: 1, b: 2 });
        expect(wrapped).toBeInstanceOf(Map);
        expect(wrapped.get('a')).toBe(1);
        expect(wrapped.get('b')).toBe(2);
    });
});
