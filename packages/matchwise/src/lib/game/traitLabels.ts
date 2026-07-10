import type { AttrValue, MatchwiseCard } from './types';

export type TraitKey = keyof Pick<MatchwiseCard, 'count' | 'glyph' | 'hue' | 'fill'>;

export const TRAIT_KEYS: TraitKey[] = ['count', 'glyph', 'hue', 'fill'];

export const TRAIT_LABELS: Record<TraitKey, string> = {
    count: 'count',
    glyph: 'shape',
    hue: 'color',
    fill: 'fill'
};

export const COUNT_VALUE_LABELS = ['1', '2', '3'] as const;
export const GLYPH_VALUE_LABELS = ['triangle', 'square', 'circle'] as const;
export const HUE_VALUE_LABELS = ['green', 'pink', 'blue'] as const;
export const FILL_VALUE_LABELS = ['solid', 'glass', 'outline'] as const;

const VALUE_LABELS: Record<TraitKey, readonly string[]> = {
    count: COUNT_VALUE_LABELS,
    glyph: GLYPH_VALUE_LABELS,
    hue: HUE_VALUE_LABELS,
    fill: FILL_VALUE_LABELS
};

export function formatTraitValues(attr: TraitKey, values: [AttrValue, AttrValue, AttrValue]): string {
    const labels = VALUE_LABELS[attr];
    return values.map(v => labels[v]).join(', ');
}
