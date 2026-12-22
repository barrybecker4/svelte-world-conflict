import type { ContentRating, Dilemma } from './types';
import { ratingAllowed } from './constants';

const modules = import.meta.glob('../data/dilemmas/*.json', {
    eager: true,
    import: 'default'
}) as Record<string, Dilemma[]>;

export const allDilemmas: Dilemma[] = Object.values(modules).flat();

const byId = new Map(allDilemmas.map(d => [d.id, d]));

export function getDilemmaById(id: string): Dilemma | undefined {
    return byId.get(id);
}

export function listDilemmas(ratingCap: ContentRating, tagFilter: string[] = []): Dilemma[] {
    const tags = tagFilter.map(t => t.toLowerCase());
    return allDilemmas.filter(d => {
        if (!ratingAllowed(d.rating, ratingCap)) return false;
        if (tags.length === 0) return true;
        return d.tags.some(t => tags.includes(t.toLowerCase()));
    });
}

export function listAllTags(): string[] {
    return [...new Set(allDilemmas.flatMap(d => d.tags))].sort();
}
