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

function matchesTags(dilemma: Dilemma, tagFilter: string[]): boolean {
    if (tagFilter.length === 0) return true;
    const tags = tagFilter.map(t => t.toLowerCase());
    return dilemma.tags.some(t => tags.includes(t.toLowerCase()));
}

export function listDilemmas(ratingCap: ContentRating, tagFilter: string[] = []): Dilemma[] {
    return allDilemmas.filter(d => ratingAllowed(d.rating, ratingCap) && matchesTags(d, tagFilter));
}

/** Empty `ratings` shows every content level. Otherwise only the selected levels. */
export function listDilemmasByRatings(ratings: ContentRating[], tagFilter: string[] = []): Dilemma[] {
    return allDilemmas.filter(d => {
        if (ratings.length > 0 && !ratings.includes(d.rating)) return false;
        return matchesTags(d, tagFilter);
    });
}

export function listAllTags(): string[] {
    return [...new Set(allDilemmas.flatMap(d => d.tags))].sort();
}
