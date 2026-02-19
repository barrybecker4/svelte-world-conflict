import { describe, it, expect } from 'vitest';
import { mapToObject, objectToMap, deserializeDate } from '../serializationUtils';

describe('mapToObject', () => {
    it('converts Map to plain object', () => {
        const map = new Map([
            ['a', 1],
            ['b', 2]
        ]);
        expect(mapToObject(map)).toEqual({ a: 1, b: 2 });
    });

    it('round-trips with objectToMap', () => {
        const map = new Map<string, number>([
            ['x', 10],
            ['y', 20]
        ]);
        const obj = mapToObject(map);
        const back = objectToMap(obj);
        expect(back.get('x')).toBe(10);
        expect(back.get('y')).toBe(20);
        expect(back.size).toBe(2);
    });
});

describe('objectToMap', () => {
    it('converts plain object to Map', () => {
        const obj = { a: 1, b: 2 };
        const map = objectToMap(obj);
        expect(map.get('a')).toBe(1);
        expect(map.get('b')).toBe(2);
    });

    it('returns same reference when given a Map', () => {
        const map = new Map([['k', 'v']]);
        expect(objectToMap(map)).toBe(map);
    });

    it('throws on null', () => {
        expect(() => objectToMap(null)).toThrow('Cannot convert to Map');
    });

    it('throws on undefined', () => {
        expect(() => objectToMap(undefined)).toThrow('Cannot convert to Map');
    });
});

describe('deserializeDate', () => {
    it('returns Date unchanged', () => {
        const d = new Date('2025-06-15');
        expect(deserializeDate(d)).toBe(d);
    });

    it('parses valid ISO string', () => {
        const d = deserializeDate('2025-06-15T12:00:00.000Z');
        expect(d).toBeInstanceOf(Date);
        expect(d.getFullYear()).toBe(2025);
        expect(d.getMonth()).toBe(5);
        expect(d.getDate()).toBe(15);
    });

    it('throws on invalid date string', () => {
        expect(() => deserializeDate('not-a-date')).toThrow('Invalid date string');
    });

    it('throws on undefined', () => {
        expect(() => deserializeDate(undefined)).toThrow('Date is required but was undefined');
    });
});
