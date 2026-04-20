import { INDUSTRIES } from '$lib/game/constants';
import type { Industry, MacroState, PolicyQuestion } from '$lib/game/types';
import type { EventEffect } from '$lib/game/types/events';
import type { TechEffect } from '$lib/game/techTree/techTreeMilestonesTypes';
import { TECH_CATEGORIES, type TechCategory } from '$lib/game/techTree/techTreeMilestonesTypes';

const EPSILON = 1e-6;
const TECH_PROGRESS_FIELD_PREFIX = 'techProgressMultiplier_';

const CATEGORY_LABELS: Record<TechCategory, string> = {
    ai: 'AI',
    robotics: 'Robotics',
    energy: 'Energy',
    materials: 'Materials',
    biotech: 'Biotech',
    neurotech: 'Neurotech',
    quantum: 'Quantum',
    space: 'Space'
};

export type MultiplierDeltaKind = 'tam' | 'tech_category' | 'tech_global';

export interface MultiplierDelta {
    kind: MultiplierDeltaKind;
    key: string;
    before: number;
    after: number;
    ratio: number;
    signedPercent: number;
}

export interface MacroMultiplierSnapshot {
    industryTAMModifiers: Partial<Record<Industry, number>>;
    techProgressMultiplier: Record<string, number>;
    globalTechProgressPolicyMultiplier: number;
}

export function captureMacroMultiplierSnapshot(macro: MacroState | null | undefined): MacroMultiplierSnapshot {
    return {
        industryTAMModifiers: { ...(macro?.industryTAMModifiers ?? {}) },
        techProgressMultiplier: { ...(macro?.techProgressMultiplier ?? {}) },
        globalTechProgressPolicyMultiplier: macro?.globalTechProgressPolicyMultiplier ?? 1
    };
}

export function getMultiplierDeltas(
    previous: MacroMultiplierSnapshot,
    next: MacroMultiplierSnapshot
): MultiplierDelta[] {
    const deltas: MultiplierDelta[] = [];

    for (const industry of Object.keys(INDUSTRIES) as Industry[]) {
        const before = previous.industryTAMModifiers[industry] ?? 1;
        const after = next.industryTAMModifiers[industry] ?? 1;
        pushDeltaIfChanged(deltas, 'tam', industry, before, after);
    }

    for (const category of TECH_CATEGORIES) {
        const before = previous.techProgressMultiplier[category] ?? 1;
        const after = next.techProgressMultiplier[category] ?? 1;
        pushDeltaIfChanged(deltas, 'tech_category', category, before, after);
    }

    pushDeltaIfChanged(
        deltas,
        'tech_global',
        'global',
        previous.globalTechProgressPolicyMultiplier ?? 1,
        next.globalTechProgressPolicyMultiplier ?? 1
    );

    return deltas;
}

function pushDeltaIfChanged(
    deltas: MultiplierDelta[],
    kind: MultiplierDeltaKind,
    key: string,
    before: number,
    after: number
): void {
    if (!Number.isFinite(before) || !Number.isFinite(after)) return;
    if (Math.abs(after - before) <= EPSILON) return;
    const safeBefore = Math.abs(before) <= EPSILON ? EPSILON : before;
    const ratio = after / safeBefore;
    deltas.push({
        kind,
        key,
        before,
        after,
        ratio,
        signedPercent: (ratio - 1) * 100
    });
}

export function formatMultiplierFloatingText(delta: MultiplierDelta, reason?: string): string {
    const change = formatSignedPercent(delta.signedPercent);
    const reasonSuffix = reason ? ` (${reason})` : '';
    if (delta.kind === 'tam') {
        const industry = delta.key as Industry;
        return `${INDUSTRIES[industry]?.name ?? industry} TAM ${change}${reasonSuffix}`;
    }
    if (delta.kind === 'tech_global') {
        return `Global Research ${change}${reasonSuffix}`;
    }
    const category = delta.key as TechCategory;
    return `${CATEGORY_LABELS[category] ?? category} Research ${change}${reasonSuffix}`;
}

export function formatMultiplierCompactValue(value: number): string {
    return `x${value.toFixed(2)}`;
}

export function formatSignedPercent(value: number): string {
    const rounded = Math.round(value * 10) / 10;
    const sign = rounded > 0 ? '+' : '';
    return `${sign}${rounded.toFixed(1)}%`;
}

export function inferMultiplierReasonFromEventTypes(eventTypes: string[]): string {
    if (eventTypes.includes('policy_resolved')) return 'Policy';
    if (eventTypes.includes('tech_unlock')) return 'Tech Unlock';
    if (eventTypes.includes('black_swan') || eventTypes.includes('world_event')) return 'Event';
    return 'Macro update';
}

export function buildMultiplierEventLinesFromEventEffects(effects: EventEffect[]): string[] {
    const tamParts: string[] = [];
    const otherLines: string[] = [];
    for (const effect of effects) {
        if (effect.type === 'industry_tam_multiply') {
            const name = INDUSTRIES[effect.target]?.name ?? effect.target;
            tamParts.push(`${name} TAM (${formatSignedPercent((effect.factor - 1) * 100)})`);
            continue;
        }
        if (effect.type === 'industry_tam_collapse') {
            const name = INDUSTRIES[effect.target]?.name ?? effect.target;
            tamParts.push(`${name} TAM (${formatSignedPercent(-99)})`);
            continue;
        }
        if (effect.type === 'tech_progress_event_factor') {
            otherLines.push(
                `Global progress (${formatSignedPercent((effect.factor - 1) * 100)})`
            );
        }
    }
    const lines: string[] = [];
    if (tamParts.length) {
        lines.push(tamParts.join(', '));
    }
    lines.push(...otherLines);
    return lines;
}

export function buildMultiplierEventLinesFromTechEffects(effects: TechEffect[]): string[] {
    const tamParts: string[] = [];
    const lines: string[] = [];
    for (const effect of effects) {
        if (effect.type === 'tam_multiply' && effect.target && effect.factor != null) {
            if (isIndustry(effect.target)) {
                tamParts.push(
                    `${INDUSTRIES[effect.target].name} TAM (${formatSignedPercent((effect.factor - 1) * 100)})`
                );
            }
            continue;
        }
        if (effect.type === 'tam_collapse' && effect.target && isIndustry(effect.target)) {
            tamParts.push(`${INDUSTRIES[effect.target].name} TAM (${formatSignedPercent(-99)})`);
            continue;
        }
        if (effect.type === 'macro_change' && effect.macroField === 'globalTechProgressPolicyMultiplier') {
            const delta = effect.macroValue ?? 0;
            const sign = delta > 0 ? '+' : '';
            lines.push(`Global progress: ${sign}${delta.toFixed(2)} (policy-style delta)`);
        }
    }
    if (tamParts.length) {
        lines.unshift(tamParts.join(', '));
    }
    return lines;
}

export function buildPolicyDeclaredMultiplierLines(question: PolicyQuestion, outcome: 'yes' | 'no'): string[] {
    const lines: string[] = [];
    const effects = outcome === 'yes' ? question.effectsYes : question.effectsNo;
    const techParts: string[] = [];
    const globalParts: string[] = [];
    for (const effect of effects) {
        if (effect.macroField.startsWith(TECH_PROGRESS_FIELD_PREFIX)) {
            const categoryKey = effect.macroField.slice(TECH_PROGRESS_FIELD_PREFIX.length) as TechCategory;
            const label = CATEGORY_LABELS[categoryKey] ?? categoryKey;
            if (effect.type === 'macro_absolute') {
                techParts.push(`${label} progress set ${formatMultiplierCompactValue(effect.value)}`);
            } else {
                const sign = effect.value > 0 ? '+' : '';
                techParts.push(`${label} progress ${sign}${effect.value.toFixed(2)}`);
            }
            continue;
        }
        if (effect.macroField === 'globalTechProgressPolicyMultiplier') {
            if (effect.type === 'macro_absolute') {
                globalParts.push(`Global progress set ${formatMultiplierCompactValue(effect.value)}`);
            } else {
                const sign = effect.value > 0 ? '+' : '';
                globalParts.push(`Global progress ${sign}${effect.value.toFixed(2)}`);
            }
        }
    }
    if (techParts.length) {
        lines.push(techParts.join(', '));
    }
    if (globalParts.length) {
        lines.push(globalParts.join(', '));
    }
    const tamEffects = outcome === 'yes' ? question.industryTamEffectsYes : question.industryTamEffectsNo;
    const tamParts: string[] = [];
    for (const tamEffect of tamEffects ?? []) {
        tamParts.push(
            `${INDUSTRIES[tamEffect.target]?.name ?? tamEffect.target} TAM (${formatSignedPercent((tamEffect.factor - 1) * 100)})`
        );
    }
    if (tamParts.length) {
        lines.push(tamParts.join(', '));
    }
    return lines;
}

export function buildMultiplierEventLinesFromDeltas(deltas: MultiplierDelta[]): string[] {
    const tam = deltas.filter((d) => d.kind === 'tam');
    const techGlobal = deltas.find((d) => d.kind === 'tech_global');
    const techCats = deltas.filter((d) => d.kind === 'tech_category');

    const tamSorted = [...tam].sort((a, b) => (a.key as string).localeCompare(b.key as string));
    const techCatSorted = [...techCats].sort(
        (a, b) =>
            TECH_CATEGORIES.indexOf(a.key as TechCategory) - TECH_CATEGORIES.indexOf(b.key as TechCategory)
    );

    const lines: string[] = [];
    if (tamSorted.length) {
        lines.push(
            tamSorted
                .map((d) => {
                    const industry = d.key as Industry;
                    return `${INDUSTRIES[industry]?.name ?? industry} TAM (${formatSignedPercent(d.signedPercent)})`;
                })
                .join(', ')
        );
    }
    if (techGlobal) {
        lines.push(`Global tech progress (${formatSignedPercent(techGlobal.signedPercent)})`);
    }
    if (techCatSorted.length) {
        lines.push(
            techCatSorted
                .map((d) => {
                    const category = d.key as TechCategory;
                    return `${CATEGORY_LABELS[category] ?? category} progress (${formatSignedPercent(d.signedPercent)})`;
                })
                .join(', ')
        );
    }
    return lines;
}

export function getMultiplierDeltaDedupeKey(delta: MultiplierDelta): string {
    return `${delta.kind}:${delta.key}:${delta.after.toFixed(4)}`;
}

function isIndustry(value: string): value is Industry {
    return value in INDUSTRIES;
}
