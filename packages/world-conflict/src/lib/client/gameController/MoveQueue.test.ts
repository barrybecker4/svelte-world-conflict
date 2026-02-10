import { describe, it, expect, beforeEach } from 'vitest';
import { MoveQueue } from './MoveQueue';
import type { QueuedMove } from './MoveQueue';

describe('MoveQueue', () => {
    let queue: MoveQueue;

    beforeEach(() => {
        queue = new MoveQueue();
    });

    describe('push', () => {
        it('should add a move to the queue', () => {
            const move: QueuedMove = { type: 'ARMY_MOVE', source: 0, destination: 1, count: 3 };
            queue.push(move);

            expect(queue.size()).toBe(1);
            expect(queue.getAll()).toEqual([move]);
        });

        it('should add multiple moves in order', () => {
            const move1: QueuedMove = { type: 'ARMY_MOVE', source: 0, destination: 1, count: 3 };
            const move2: QueuedMove = { type: 'BUILD', regionIndex: 5, upgradeIndex: 2 };
            const move3: QueuedMove = { type: 'ARMY_MOVE', source: 2, destination: 3, count: 1 };

            queue.push(move1);
            queue.push(move2);
            queue.push(move3);

            expect(queue.getAll()).toEqual([move1, move2, move3]);
        });
    });

    describe('pop', () => {
        it('should remove and return the last move', () => {
            const move1: QueuedMove = { type: 'ARMY_MOVE', source: 0, destination: 1, count: 3 };
            const move2: QueuedMove = { type: 'BUILD', regionIndex: 5 };

            queue.push(move1);
            queue.push(move2);

            const popped = queue.pop();

            expect(popped).toEqual(move2);
            expect(queue.size()).toBe(1);
            expect(queue.getAll()).toEqual([move1]);
        });

        it('should return undefined when queue is empty', () => {
            expect(queue.pop()).toBeUndefined();
        });

        it('should allow popping all moves one by one', () => {
            const move1: QueuedMove = { type: 'ARMY_MOVE', source: 0, destination: 1, count: 2 };
            const move2: QueuedMove = { type: 'BUILD', regionIndex: 3 };

            queue.push(move1);
            queue.push(move2);

            expect(queue.pop()).toEqual(move2);
            expect(queue.pop()).toEqual(move1);
            expect(queue.pop()).toBeUndefined();
            expect(queue.isEmpty()).toBe(true);
        });
    });

    describe('getAll', () => {
        it('should return an empty array when queue is empty', () => {
            expect(queue.getAll()).toEqual([]);
        });

        it('should return a copy of the queue', () => {
            const move: QueuedMove = { type: 'ARMY_MOVE', source: 0, destination: 1, count: 5 };
            queue.push(move);

            const all = queue.getAll();
            all.push({ type: 'BUILD', regionIndex: 9 });

            expect(queue.size()).toBe(1);
        });
    });

    describe('clear', () => {
        it('should remove all moves from the queue', () => {
            queue.push({ type: 'ARMY_MOVE', source: 0, destination: 1, count: 1 });
            queue.push({ type: 'BUILD', regionIndex: 2 });

            queue.clear();

            expect(queue.isEmpty()).toBe(true);
            expect(queue.size()).toBe(0);
            expect(queue.getAll()).toEqual([]);
        });

        it('should be safe to call on an empty queue', () => {
            queue.clear();
            expect(queue.isEmpty()).toBe(true);
        });
    });

    describe('isEmpty', () => {
        it('should return true for a new queue', () => {
            expect(queue.isEmpty()).toBe(true);
        });

        it('should return false after pushing a move', () => {
            queue.push({ type: 'ARMY_MOVE', source: 0, destination: 1, count: 1 });
            expect(queue.isEmpty()).toBe(false);
        });

        it('should return true after pushing and popping a move', () => {
            queue.push({ type: 'BUILD', regionIndex: 0 });
            queue.pop();
            expect(queue.isEmpty()).toBe(true);
        });
    });

    describe('size', () => {
        it('should return 0 for a new queue', () => {
            expect(queue.size()).toBe(0);
        });

        it('should track the number of moves', () => {
            queue.push({ type: 'ARMY_MOVE', source: 0, destination: 1, count: 1 });
            expect(queue.size()).toBe(1);

            queue.push({ type: 'BUILD', regionIndex: 2 });
            expect(queue.size()).toBe(2);

            queue.pop();
            expect(queue.size()).toBe(1);

            queue.clear();
            expect(queue.size()).toBe(0);
        });
    });
});
