import type { BlueprintEntityKind, LevelBlueprint, ScenarioLevelConstraints } from '../types';
import { adjacenciesForLevel, roomsForLevel } from '../constraints/levelConstraints';
import { validateAuthoredTileGrid } from './validateAuthoredTileGrid';
import { validateBlueprintAgainstConstraints } from './blueprintValidator';

export interface VariantSetIssue {
    levelId: string;
    message: string;
}

function connectionPairs(blueprint: LevelBlueprint): Set<string> {
    const pairs = new Set<string>();
    for (const c of blueprint.connections) {
        const a = c.from < c.to ? c.from : c.to;
        const b = c.from < c.to ? c.to : c.from;
        pairs.add(`${a}|${b}`);
    }
    return pairs;
}

function entityCountsByKind(blueprint: LevelBlueprint): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const e of blueprint.entities) {
        counts[e.kind] = (counts[e.kind] ?? 0) + 1;
    }
    return counts;
}

function budgetRange(
    constraints: ScenarioLevelConstraints,
    levelId: string,
    kind: BlueprintEntityKind
): { min: number; max: number } | undefined {
    const budget = constraints.contentBudgets?.[levelId];
    if (!budget) return undefined;
    if (kind === 'monster') return { min: budget.minMonsters ?? 0, max: budget.maxMonsters ?? 0 };
    if (kind === 'trap') return { min: budget.minTraps ?? 0, max: budget.maxTraps ?? 0 };
    if (kind === 'treasure') return { min: budget.minTreasure ?? 0, max: budget.maxTreasure ?? 0 };
    return undefined;
}

export function validateVariantSetForLevel(
    constraints: ScenarioLevelConstraints,
    levelId: string,
    variants: Record<string, LevelBlueprint>
): VariantSetIssue[] {
    const issues: VariantSetIssue[] = [];
    const variantIds = Object.keys(variants);
    if (variantIds.length === 0) return issues;

    const requiredRoomIds = new Set(
        roomsForLevel(constraints, levelId).map((r) => r.roomId)
    );
    const requiredPairs = new Set(
        adjacenciesForLevel(constraints, levelId).map((a) => {
            const x = a.from < a.to ? a.from : a.to;
            const y = a.from < a.to ? a.to : a.from;
            return `${x}|${y}`;
        })
    );

    const referenceId = variantIds[0]!;
    const reference = variants[referenceId]!;

    for (const [variantId, blueprint] of Object.entries(variants)) {
        const bpValidation = validateBlueprintAgainstConstraints(blueprint, constraints);
        if (!bpValidation.ok) {
            issues.push({
                levelId,
                message: `${variantId}: ${bpValidation.issues.map((i) => i.message).join('; ')}`
            });
        }
        if (!blueprint.authoredTileGrid) {
            issues.push({ levelId, message: `${variantId}: missing authoredTileGrid` });
        } else {
            const tileValidation = validateAuthoredTileGrid(
                blueprint,
                constraints,
                blueprint.authoredTileGrid
            );
            if (!tileValidation.ok) {
                issues.push({
                    levelId,
                    message: `${variantId} tiles: ${tileValidation.issues.map((i) => i.message).join('; ')}`
                });
            }
        }

        const roomIds = new Set(blueprint.rooms.map((r) => r.id));
        for (const id of requiredRoomIds) {
            if (!roomIds.has(id)) {
                issues.push({ levelId, message: `${variantId}: missing room ${id}` });
            }
        }
        for (const id of roomIds) {
            if (!requiredRoomIds.has(id)) {
                issues.push({ levelId, message: `${variantId}: unknown room ${id}` });
            }
        }

        const pairs = connectionPairs(blueprint);
        for (const pair of requiredPairs) {
            if (!pairs.has(pair)) {
                issues.push({
                    levelId,
                    message: `${variantId}: missing connection ${pair.replace('|', '–')}`
                });
            }
        }

        const counts = entityCountsByKind(blueprint);
        for (const kind of ['monster', 'trap', 'treasure'] as const) {
            const range = budgetRange(constraints, levelId, kind);
            if (!range) continue;
            const n = counts[kind] ?? 0;
            if (n < range.min || n > range.max) {
                issues.push({
                    levelId,
                    message: `${variantId}: ${kind} count ${n} outside ${range.min}–${range.max}`
                });
            }
        }
    }

    if (variantIds.length > 1) {
        const refPairs = connectionPairs(reference);
        for (const [variantId, blueprint] of Object.entries(variants)) {
            if (variantId === referenceId) continue;
            const pairs = connectionPairs(blueprint);
            for (const pair of refPairs) {
                if (!pairs.has(pair)) {
                    issues.push({
                        levelId,
                        message: `${variantId}: connection set differs from ${referenceId} (${pair})`
                    });
                }
            }
        }
    }

    const layouts = variantIds.map((id) => {
        const bp = variants[id]!;
        return id + bp.rooms.map((r) => `${r.id}@${r.x},${r.y}`).sort().join(';');
    });
    const uniqueLayouts = new Set(layouts);
    if (uniqueLayouts.size < variantIds.length && variantIds.length > 1) {
        issues.push({
            levelId,
            message: `variants share identical room layout (${variantIds.join(', ')})`
        });
    }

    return issues;
}

export function validateVariantSet(
    constraints: ScenarioLevelConstraints,
    levels: Record<string, Record<string, LevelBlueprint>>
): { ok: true } | { ok: false; issues: VariantSetIssue[] } {
    const issues: VariantSetIssue[] = [];
    for (const [levelId, variants] of Object.entries(levels)) {
        issues.push(...validateVariantSetForLevel(constraints, levelId, variants));
    }
    if (issues.length > 0) {
        return { ok: false, issues };
    }
    return { ok: true };
}
