import type { DilemmaJudgeMeta } from './judge';
import { allDilemmas, getDilemmaById } from './dilemmaBank';

export function getJudgeMeta(dilemmaId: string): DilemmaJudgeMeta | undefined {
    const d = getDilemmaById(dilemmaId);
    if (!d?.judge) return undefined;
    return {
        ...d.judge,
        tags: d.tags
    };
}

export function listJudgeMetaIds(): string[] {
    return allDilemmas.filter(d => d.judge).map(d => d.id).sort();
}
