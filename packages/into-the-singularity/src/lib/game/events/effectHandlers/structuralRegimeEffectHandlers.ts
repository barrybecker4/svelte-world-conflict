import type { MacroState, StructuralRegimeShiftEffect, TechMilestoneUnlockEffect } from '../../types';
import { TECH_MILESTONES } from '../../techTree/techTreeMilestones';

export function applyStructuralRegimeShift(
    effect: StructuralRegimeShiftEffect,
    macro: MacroState,
    eventId: string
): void {
    const payload = effect.structuralRegimeShift;
    if (!payload) {
        throw new Error(`structural_regime_shift effect for "${eventId}" is missing structuralRegimeShift payload`);
    }
    const shifts = macro.structuralRegimeShifts ?? {};
    macro.structuralRegimeShifts = shifts;
    shifts[eventId] = {
        decayRate: payload.decayRate,
        remainingYears: payload.durationYears,
        durationYears: payload.durationYears,
        assetMultipliers: { ...payload.assetMultipliers }
    };
}

export function applyTechMilestoneUnlock(effect: TechMilestoneUnlockEffect, macro: MacroState): void {
    const milestoneId = effect.target;
    const milestone = TECH_MILESTONES.find(m => m.id === milestoneId);
    if (!milestone) {
        throw new Error(`tech_milestone_unlock: unknown milestone id "${milestoneId}"`);
    }
    if (macro.achievedMilestones.includes(milestoneId)) return;
    const prerequisitesMet = milestone.prerequisites.every(prerequisite =>
        macro.achievedMilestones.includes(prerequisite)
    );
    if (!prerequisitesMet) return;
    macro.achievedMilestones.push(milestoneId);
}
