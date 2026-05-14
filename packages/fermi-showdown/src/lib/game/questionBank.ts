import type { Difficulty, FermiQuestion } from './types';
import raw from '../data/questions.json';

const all = raw as FermiQuestion[];

const byId = new Map(all.map(q => [q.id, q]));

export function getQuestionById(id: string): FermiQuestion | undefined {
    return byId.get(id);
}

function shuffle<T>(arr: T[], rng: () => number): void {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const t = arr[i]!;
        arr[i] = arr[j]!;
        arr[j] = t;
    }
}

export function buildQuestionDeck(
    difficulty: Difficulty,
    totalRounds: number,
    rng: () => number = Math.random
): string[] {
    const pool = all.filter(q => q.difficulty === difficulty);
    if (pool.length === 0) {
        throw new Error(`No questions for difficulty: ${difficulty}`);
    }
    const copy = [...pool];
    shuffle(copy, rng);
    const ids = copy.map(q => q.id);
    const out: string[] = [];
    for (let i = 0; i < totalRounds; i++) {
        out.push(ids[i % ids.length]!);
    }
    return out;
}

export function listQuestionCountByDifficulty(): Record<Difficulty, number> {
    return {
        easy: all.filter(q => q.difficulty === 'easy').length,
        medium: all.filter(q => q.difficulty === 'medium').length,
        hard: all.filter(q => q.difficulty === 'hard').length
    };
}
