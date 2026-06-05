import { describe, expect, it } from 'vitest';
import {
    buildLevelBlueprintSystemPrompt,
    LEVEL_BLUEPRINT_SCHEMA_HINT
} from './levelBlueprintPrompts';
import { requireLevelConstraints } from '@dnd/game-core/level/constraints/levelConstraints';

describe('levelBlueprintPrompts', () => {
    it('includes required rooms and adjacencies', () => {
        const constraints = requireLevelConstraints('sunless-citadel');
        const prompt = buildLevelBlueprintSystemPrompt(constraints, 'citadel_l1', 'game-123');
        expect(prompt).toContain('entry-chamber');
        expect(prompt).toContain('kobold-lair');
        expect(prompt).toContain('game-123:citadel_l1');
        expect(LEVEL_BLUEPRINT_SCHEMA_HINT).toContain('entities');
    });
});
