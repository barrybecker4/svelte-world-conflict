import { describe, it, expect } from 'vitest';
import { RandomNumberGenerator, type RNGState } from './RandomNumberGenerator';

describe('RandomNumberGenerator', () => {
    describe('constructor', () => {
        it('should create RNG with seed', () => {
            const rng = new RandomNumberGenerator('test-seed');
            expect(rng).toBeInstanceOf(RandomNumberGenerator);
        });

        it('should create RNG with seed and serialized state', () => {
            const rng1 = new RandomNumberGenerator('test-seed');
            const state = rng1.getState();
            const rng2 = new RandomNumberGenerator('test-seed', state.state);
            expect(rng2).toBeInstanceOf(RandomNumberGenerator);
        });
    });

    describe('next', () => {
        it('should generate numbers in range [0, 1)', () => {
            const rng = new RandomNumberGenerator('test-seed');
            for (let i = 0; i < 100; i++) {
                const value = rng.next();
                expect(value).toBeGreaterThanOrEqual(0);
                expect(value).toBeLessThan(1);
            }
        });

        it('should produce deterministic results with same seed', () => {
            const rng1 = new RandomNumberGenerator('test-seed');
            const rng2 = new RandomNumberGenerator('test-seed');
            
            const values1 = Array.from({ length: 10 }, () => rng1.next());
            const values2 = Array.from({ length: 10 }, () => rng2.next());
            
            expect(values1).toEqual(values2);
        });

        it('should produce different results with different seeds', () => {
            const rng1 = new RandomNumberGenerator('seed1');
            const rng2 = new RandomNumberGenerator('seed2');
            
            const values1 = Array.from({ length: 10 }, () => rng1.next());
            const values2 = Array.from({ length: 10 }, () => rng2.next());
            
            expect(values1).not.toEqual(values2);
        });
    });

    describe('nextInt', () => {
        it('should generate integers in range [min, max] inclusive', () => {
            const rng = new RandomNumberGenerator('test-seed');
            const min = 5;
            const max = 10;
            
            for (let i = 0; i < 100; i++) {
                const value = rng.nextInt(min, max);
                expect(value).toBeGreaterThanOrEqual(min);
                expect(value).toBeLessThanOrEqual(max);
                expect(Number.isInteger(value)).toBe(true);
            }
        });

        it('should handle single value range', () => {
            const rng = new RandomNumberGenerator('test-seed');
            expect(rng.nextInt(5, 5)).toBe(5);
        });

        it('should produce deterministic results with same seed', () => {
            const rng1 = new RandomNumberGenerator('test-seed');
            const rng2 = new RandomNumberGenerator('test-seed');
            
            const values1 = Array.from({ length: 10 }, () => rng1.nextInt(1, 100));
            const values2 = Array.from({ length: 10 }, () => rng2.nextInt(1, 100));
            
            expect(values1).toEqual(values2);
        });

        it('should handle negative ranges', () => {
            const rng = new RandomNumberGenerator('test-seed');
            for (let i = 0; i < 100; i++) {
                const value = rng.nextInt(-10, -5);
                expect(value).toBeGreaterThanOrEqual(-10);
                expect(value).toBeLessThanOrEqual(-5);
            }
        });
    });

    describe('nextIntExclusive', () => {
        it('should generate integers in range [min, max) exclusive', () => {
            const rng = new RandomNumberGenerator('test-seed');
            const min = 5;
            const max = 10;
            
            for (let i = 0; i < 100; i++) {
                const value = rng.nextIntExclusive(min, max);
                expect(value).toBeGreaterThanOrEqual(min);
                expect(value).toBeLessThan(max);
                expect(Number.isInteger(value)).toBe(true);
            }
        });

        it('should produce deterministic results with same seed', () => {
            const rng1 = new RandomNumberGenerator('test-seed');
            const rng2 = new RandomNumberGenerator('test-seed');
            
            const values1 = Array.from({ length: 10 }, () => rng1.nextIntExclusive(1, 100));
            const values2 = Array.from({ length: 10 }, () => rng2.nextIntExclusive(1, 100));
            
            expect(values1).toEqual(values2);
        });

        it('should never return max value', () => {
            const rng = new RandomNumberGenerator('test-seed');
            const min = 0;
            const max = 5;
            
            for (let i = 0; i < 1000; i++) {
                const value = rng.nextIntExclusive(min, max);
                expect(value).toBeLessThan(max);
            }
        });
    });

    describe('rollDice', () => {
        it('should generate integers from 1 to sides inclusive', () => {
            const rng = new RandomNumberGenerator('test-seed');
            const sides = 6;
            
            for (let i = 0; i < 100; i++) {
                const value = rng.rollDice(sides);
                expect(value).toBeGreaterThanOrEqual(1);
                expect(value).toBeLessThanOrEqual(sides);
                expect(Number.isInteger(value)).toBe(true);
            }
        });

        it('should produce deterministic results with same seed', () => {
            const rng1 = new RandomNumberGenerator('test-seed');
            const rng2 = new RandomNumberGenerator('test-seed');
            
            const values1 = Array.from({ length: 10 }, () => rng1.rollDice(20));
            const values2 = Array.from({ length: 10 }, () => rng2.rollDice(20));
            
            expect(values1).toEqual(values2);
        });

        it('should handle single-sided dice', () => {
            const rng = new RandomNumberGenerator('test-seed');
            expect(rng.rollDice(1)).toBe(1);
        });
    });

    describe('chance', () => {
        it('should return boolean', () => {
            const rng = new RandomNumberGenerator('test-seed');
            for (let i = 0; i < 100; i++) {
                const value = rng.chance(0.5);
                expect(typeof value).toBe('boolean');
            }
        });

        it('should always return true for probability 1', () => {
            const rng = new RandomNumberGenerator('test-seed');
            for (let i = 0; i < 100; i++) {
                expect(rng.chance(1)).toBe(true);
            }
        });

        it('should always return false for probability 0', () => {
            const rng = new RandomNumberGenerator('test-seed');
            for (let i = 0; i < 100; i++) {
                expect(rng.chance(0)).toBe(false);
            }
        });

        it('should produce deterministic results with same seed', () => {
            const rng1 = new RandomNumberGenerator('test-seed');
            const rng2 = new RandomNumberGenerator('test-seed');
            
            const values1 = Array.from({ length: 10 }, () => rng1.chance(0.5));
            const values2 = Array.from({ length: 10 }, () => rng2.chance(0.5));
            
            expect(values1).toEqual(values2);
        });
    });

    describe('shuffle', () => {
        it('should shuffle array in place', () => {
            const rng = new RandomNumberGenerator('test-seed');
            const array = [1, 2, 3, 4, 5];
            const shuffled = rng.shuffle(array);
            
            expect(shuffled).toBe(array);
            expect(shuffled.length).toBe(5);
            expect(new Set(shuffled)).toEqual(new Set([1, 2, 3, 4, 5]));
        });

        it('should produce deterministic shuffle with same seed', () => {
            const rng1 = new RandomNumberGenerator('test-seed');
            const rng2 = new RandomNumberGenerator('test-seed');
            
            const array1 = [1, 2, 3, 4, 5];
            const array2 = [1, 2, 3, 4, 5];
            
            rng1.shuffle(array1);
            rng2.shuffle(array2);
            
            expect(array1).toEqual(array2);
        });

        it('should handle empty array', () => {
            const rng = new RandomNumberGenerator('test-seed');
            const array: number[] = [];
            const shuffled = rng.shuffle(array);
            
            expect(shuffled).toEqual([]);
        });

        it('should handle single element array', () => {
            const rng = new RandomNumberGenerator('test-seed');
            const array = [42];
            const shuffled = rng.shuffle(array);
            
            expect(shuffled).toEqual([42]);
        });

        it('should handle array of strings', () => {
            const rng = new RandomNumberGenerator('test-seed');
            const array = ['a', 'b', 'c', 'd'];
            const original = [...array];
            rng.shuffle(array);
            
            expect(array.length).toBe(4);
            expect(new Set(array)).toEqual(new Set(original));
        });
    });

    describe('pick', () => {
        it('should pick element from array', () => {
            const rng = new RandomNumberGenerator('test-seed');
            const array = [1, 2, 3, 4, 5];
            
            for (let i = 0; i < 100; i++) {
                const picked = rng.pick(array);
                expect(array).toContain(picked);
            }
        });

        it('should produce deterministic picks with same seed', () => {
            const rng1 = new RandomNumberGenerator('test-seed');
            const rng2 = new RandomNumberGenerator('test-seed');
            
            const array = [1, 2, 3, 4, 5];
            const picks1 = Array.from({ length: 10 }, () => rng1.pick(array));
            const picks2 = Array.from({ length: 10 }, () => rng2.pick(array));
            
            expect(picks1).toEqual(picks2);
        });

        it('should handle single element array', () => {
            const rng = new RandomNumberGenerator('test-seed');
            const array = [42];
            expect(rng.pick(array)).toBe(42);
        });
    });

    describe('getState', () => {
        it('should return state with seed and state object', () => {
            const rng = new RandomNumberGenerator('test-seed');
            const state = rng.getState();
            
            expect(state).toHaveProperty('seed');
            expect(state).toHaveProperty('state');
            expect(state.seed).toBe('test-seed');
            expect(state.state).toBeDefined();
        });

        it('should return different state after generating numbers', () => {
            const rng = new RandomNumberGenerator('test-seed');
            const state1 = rng.getState();
            rng.next();
            const state2 = rng.getState();
            
            expect(state1.seed).toBe(state2.seed);
            expect(state1.state).not.toEqual(state2.state);
        });
    });

    describe('fromState', () => {
        it('should create RNG from state', () => {
            const rng1 = new RandomNumberGenerator('test-seed');
            rng1.next();
            rng1.next();
            
            const state = rng1.getState();
            const rng2 = RandomNumberGenerator.fromState(state);
            
            expect(rng2).toBeInstanceOf(RandomNumberGenerator);
        });

        it('should restore RNG to exact same state', () => {
            const rng1 = new RandomNumberGenerator('test-seed');
            for (let i = 0; i < 5; i++) {
                rng1.next();
            }
            
            const state = rng1.getState();
            const rng2 = RandomNumberGenerator.fromState(state);
            
            const values1: number[] = [];
            const values2: number[] = [];
            for (let i = 0; i < 5; i++) {
                values1.push(rng1.next());
                values2.push(rng2.next());
            }
            
            expect(values1).toEqual(values2);
        });

        it('should continue from restored state', () => {
            const rng1 = new RandomNumberGenerator('test-seed');
            rng1.next();
            rng1.next();
            rng1.next();
            
            const state = rng1.getState();
            const nextValue1 = rng1.next();
            
            const rng2 = RandomNumberGenerator.fromState(state);
            const nextValue2 = rng2.next();
            
            expect(nextValue1).toBe(nextValue2);
        });
    });

    describe('copy', () => {
        it('should create copy of RNG', () => {
            const rng1 = new RandomNumberGenerator('test-seed');
            const rng2 = rng1.copy();
            
            expect(rng2).toBeInstanceOf(RandomNumberGenerator);
            expect(rng2).not.toBe(rng1);
        });

        it('should create independent copy with same state', () => {
            const rng1 = new RandomNumberGenerator('test-seed');
            rng1.next();
            rng1.next();
            
            const rng2 = rng1.copy();
            
            const next1 = rng1.next();
            const next2 = rng2.next();
            
            expect(next1).toBe(next2);
        });

        it('should allow independent progression after copy', () => {
            const rng1 = new RandomNumberGenerator('test-seed');
            rng1.next();
            rng1.next();
            
            const rng2 = rng1.copy();
            
            const values1 = [rng1.next(), rng1.next(), rng1.next()];
            const values2 = [rng2.next(), rng2.next(), rng2.next()];
            
            expect(values1).toEqual(values2);
        });
    });

    describe('integration tests', () => {
        it('should maintain determinism across all methods', () => {
            const rng1 = new RandomNumberGenerator('integration-test');
            const rng2 = new RandomNumberGenerator('integration-test');
            
            const results1 = {
                next: rng1.next(),
                nextInt: rng1.nextInt(1, 100),
                nextIntExclusive: rng1.nextIntExclusive(1, 100),
                rollDice: rng1.rollDice(20),
                chance: rng1.chance(0.5),
                pick: rng1.pick([1, 2, 3, 4, 5]),
            };
            
            const results2 = {
                next: rng2.next(),
                nextInt: rng2.nextInt(1, 100),
                nextIntExclusive: rng2.nextIntExclusive(1, 100),
                rollDice: rng2.rollDice(20),
                chance: rng2.chance(0.5),
                pick: rng2.pick([1, 2, 3, 4, 5]),
            };
            
            expect(results1).toEqual(results2);
        });

        it('should handle state serialization and restoration workflow', () => {
            const rng1 = new RandomNumberGenerator('workflow-test');
            
            const valuesBefore: number[] = [];
            for (let i = 0; i < 3; i++) {
                valuesBefore.push(rng1.next());
            }
            
            const state = rng1.getState();
            const rng2 = RandomNumberGenerator.fromState(state);
            
            const valuesAfter: number[] = [];
            for (let i = 0; i < 3; i++) {
                valuesAfter.push(rng2.next());
            }
            
            const rng3 = new RandomNumberGenerator('workflow-test');
            for (let i = 0; i < 3; i++) {
                rng3.next();
            }
            const expectedValues: number[] = [];
            for (let i = 0; i < 3; i++) {
                expectedValues.push(rng3.next());
            }
            
            expect(valuesAfter).toEqual(expectedValues);
        });
    });
});
