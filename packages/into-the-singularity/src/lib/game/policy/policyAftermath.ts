import type { Industry } from '../types/core';
import type { PolicyQuestion } from '../types/policy';
import { INDUSTRIES } from '../constants';

export interface PolicyAftermathParts {
    consequence: string;
    macroHints: string[];
    aftermathIndustryLine: string;
}

const TAM_EPS = 1e-6;
const MAX_MACRO_HINTS = 3;
const MAX_INDUSTRY_MENTIONS = 4;
export const MAX_POLICY_AFTERMATH_SUMMARY_CHARS = 500;

function industryName(id: Industry): string {
    return INDUSTRIES[id]?.name ?? id;
}

/**
 * Top macro effect descriptions for the winning branch (by |value|), deduped.
 */
export function buildMacroHintsForOutcome(question: PolicyQuestion, outcome: 'yes' | 'no'): string[] {
    const effects = outcome === 'yes' ? question.effectsYes : question.effectsNo;
    const sorted = [...effects].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    const seen = new Set<string>();
    const out: string[] = [];
    for (const e of sorted) {
        const d = e.description.trim();
        if (!d || seen.has(d)) continue;
        seen.add(d);
        out.push(d);
        if (out.length >= MAX_MACRO_HINTS) break;
    }
    return out;
}

function buildAftermathIndustryLine(question: PolicyQuestion, outcome: 'yes' | 'no'): string {
    const beneficiaries = outcome === 'yes' ? question.industryBenefitYes : question.industryBenefitNo;
    const headwinds = outcome === 'yes' ? question.industryBenefitNo : question.industryBenefitYes;
    const tamEffects = outcome === 'yes' ? question.industryTamEffectsYes : question.industryTamEffectsNo;

    const used = new Set<Industry>();
    let count = 0;

    const takeNames = (ids: Industry[] | undefined): string[] => {
        const names: string[] = [];
        for (const id of ids ?? []) {
            if (count >= MAX_INDUSTRY_MENTIONS) break;
            if (used.has(id)) continue;
            used.add(id);
            names.push(industryName(id));
            count++;
        }
        return names;
    };

    const benNames = takeNames(beneficiaries);
    const headNames = takeNames(headwinds);

    const tamClauses: string[] = [];
    for (const { target, factor } of tamEffects ?? []) {
        if (count >= MAX_INDUSTRY_MENTIONS) break;
        if (used.has(target)) continue;
        if (Math.abs(factor - 1) <= TAM_EPS) continue;
        used.add(target);
        count++;
        const dir = factor > 1 ? 'larger' : 'smaller';
        tamClauses.push(`${industryName(target)}: ${dir} addressable market`);
    }

    const clauses: string[] = [];
    if (benNames.length) {
        clauses.push(`Tailwinds for ${formatNameList(benNames)}`);
    }
    if (headNames.length) {
        clauses.push(`Headwinds for ${formatNameList(headNames)}`);
    }
    if (tamClauses.length) {
        clauses.push(tamClauses.join('; '));
    }
    return clauses.join('. ');
}

function formatNameList(names: string[]): string {
    if (names.length === 1) return names[0];
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

export function buildPolicyAftermathParts(question: PolicyQuestion, outcome: 'yes' | 'no'): PolicyAftermathParts {
    const consequenceRaw = outcome === 'yes' ? question.consequenceYes : question.consequenceNo;
    const consequence = (consequenceRaw ?? '').trim();
    return {
        consequence,
        macroHints: buildMacroHintsForOutcome(question, outcome),
        aftermathIndustryLine: buildAftermathIndustryLine(question, outcome)
    };
}

export function formatPolicyAftermathSummary(parts: PolicyAftermathParts): string {
    const chunks: string[] = [];
    const c = parts.consequence;
    if (c) {
        chunks.push(/[.!?]$/.test(c) ? c : `${c}.`);
    }
    if (parts.macroHints.length) {
        chunks.push(`Macro: ${parts.macroHints.join('; ')}.`);
    }
    if (parts.aftermathIndustryLine) {
        chunks.push(`Industries: ${parts.aftermathIndustryLine}.`);
    }
    let s = chunks.join(' ').trim();
    if (s.length > MAX_POLICY_AFTERMATH_SUMMARY_CHARS) {
        s = truncateWithEllipsis(s, MAX_POLICY_AFTERMATH_SUMMARY_CHARS);
    }
    return s;
}

function truncateWithEllipsis(text: string, max: number): string {
    if (text.length <= max) return text;
    const cut = max - 1;
    let s = text.slice(0, cut).trimEnd();
    const lastSpace = s.lastIndexOf(' ');
    if (lastSpace > Math.floor(max * 0.55)) {
        s = s.slice(0, lastSpace).trimEnd();
    }
    return `${s}…`;
}

export function buildPolicyAftermathSummary(question: PolicyQuestion, outcome: 'yes' | 'no'): string {
    return formatPolicyAftermathSummary(buildPolicyAftermathParts(question, outcome));
}

export interface PolicyResolvedAftermathCardFields {
    consequence: string;
    hints: string[];
    industryLine: string;
    multiplierEffects: string[];
}

/**
 * When present, Events/recap can show a structured aftermath card instead of a single paragraph.
 */
export function getPolicyResolvedAftermathCardFields(
    data: Record<string, unknown> | undefined
): PolicyResolvedAftermathCardFields | null {
    if (!data) return null;
    const hints = Array.isArray(data.aftermathMacroHints)
        ? data.aftermathMacroHints.filter((x): x is string => typeof x === 'string')
        : [];
    const industryLine = typeof data.aftermathIndustryLine === 'string' ? data.aftermathIndustryLine.trim() : '';
    const multiplierEffects = Array.isArray(data.multiplierEffects)
        ? data.multiplierEffects.filter((x): x is string => typeof x === 'string')
        : [];
    if (hints.length === 0 && !industryLine && multiplierEffects.length === 0) return null;
    const consequence = typeof data.consequence === 'string' ? data.consequence.trim() : '';
    return { consequence, hints, industryLine, multiplierEffects };
}
