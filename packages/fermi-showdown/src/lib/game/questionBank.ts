import type { Difficulty, FermiQuestion } from './types';

const modules = import.meta.glob('../data/questions/*.json', {
    eager: true,
    import: 'default'
}) as Record<string, FermiQuestion[]>;

const all = Object.values(modules).flat();

/** Merged question rows for unit tests (same ordering as build-time merge). */
export const allFermiQuestions: FermiQuestion[] = all;

const byId = new Map(all.map(q => [q.id, q]));

export function getVariantGroup(question: FermiQuestion): string {
    return question.variantGroup ?? question.id;
}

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

    const byGroup = new Map<string, FermiQuestion[]>();
    for (const q of pool) {
        const group = getVariantGroup(q);
        const list = byGroup.get(group);
        if (list) {
            list.push(q);
        } else {
            byGroup.set(group, [q]);
        }
    }

    const groups = [...byGroup.entries()];
    shuffle(groups, rng);
    const groupOrder = groups.map(([group]) => group);

    const out: string[] = [];
    for (let i = 0; i < totalRounds; i++) {
        const group = groupOrder[i % groupOrder.length]!;
        const variants = byGroup.get(group)!;
        const pick = variants[Math.floor(rng() * variants.length)]!;
        out.push(pick.id);
    }
    return out;
}

export function listQuestionCountByDifficulty(): Record<Difficulty, number> {
    const countGroups = (difficulty: Difficulty) => {
        const groups = new Set(
            all.filter(q => q.difficulty === difficulty).map(getVariantGroup)
        );
        return groups.size;
    };
    return {
        easy: countGroups('easy'),
        medium: countGroups('medium'),
        hard: countGroups('hard')
    };
}
