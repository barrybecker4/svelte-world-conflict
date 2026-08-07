import type { SubSkill } from '@mastery-quest/game-core/types';
import type { EvaluationResult } from './types';
import { shouldSkipConceptImage } from '../image/conceptImagePolicy';

export type SanitizeEvaluationOpts = {
    currentSubSkillId: string;
    subSkills: SubSkill[];
    masteryThreshold: number;
    /** Mastery % on currentSubSkillId before this turn's delta */
    currentMastery: number;
    /** Per-skill mastery before this turn (used to pick the real next skill) */
    subSkillMastery: Record<string, number>;
    onlyClarifications: boolean;
};

/**
 * Deterministic post-processing for Phase 1 LLM output.
 * Keeps mastery on the student's current sub-skill and aligns delta / next-skill
 * with the correct flag so a confused evaluator cannot regress progress.
 */
export function sanitizeEvaluationResult(
    result: EvaluationResult,
    opts: SanitizeEvaluationOpts
): EvaluationResult {
    const sanitized: EvaluationResult = { ...result, subSkillId: opts.currentSubSkillId };

    if (opts.onlyClarifications) {
        sanitized.correct = false;
        sanitized.masteryDelta = 0;
        sanitized.triggerBroadcast = false;
        sanitized.nextSubSkillId = undefined;
        return sanitized;
    }

    // Align delta with the correctness verdict (LLM often contradicts itself).
    if (sanitized.correct && sanitized.masteryDelta <= 0) {
        sanitized.masteryDelta = 15;
    } else if (!sanitized.correct && sanitized.masteryDelta > 0) {
        sanitized.masteryDelta = -5;
    }

    sanitized.masteryDelta = Math.max(-10, Math.min(20, sanitized.masteryDelta));

    const projected = Math.max(
        0,
        Math.min(100, opts.currentMastery + sanitized.masteryDelta)
    );

    if (projected >= opts.masteryThreshold) {
        const simulatedMastery = {
            ...opts.subSkillMastery,
            [opts.currentSubSkillId]: projected
        };
        const next = firstUnmasteredSubSkillId(opts.subSkills, simulatedMastery, opts.masteryThreshold);
        // Only advance when the skill just completed is no longer the first unmastered one.
        sanitized.nextSubSkillId =
            next && next !== opts.currentSubSkillId ? next : undefined;
    } else {
        sanitized.nextSubSkillId = undefined;
    }

    // Flux cannot render readable math; drop unsuitable concept-image requests early
    // so the response phase does not claim an image was generated.
    if (shouldSkipConceptImage(sanitized.shouldGenerateImage, sanitized.imagePrompt)) {
        sanitized.shouldGenerateImage = false;
        sanitized.imagePrompt = undefined;
    }

    return sanitized;
}

function firstUnmasteredSubSkillId(
    subSkills: SubSkill[],
    subSkillMastery: Record<string, number>,
    threshold: number
): string | null {
    const ordered = [...subSkills].sort((a, b) => a.order - b.order);
    for (const skill of ordered) {
        if ((subSkillMastery[skill.id] ?? 0) < threshold) return skill.id;
    }
    return null;
}
