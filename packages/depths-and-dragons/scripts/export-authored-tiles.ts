/**
 * Bakes procedural tile carving into static JSON for each static blueprint variant.
 * Re-run after changing room layout in variant-a.ts:
 *   npm run export:maps -w depths-and-dragons
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakeAuthoredTileGrid } from '../src/lib/game/level/blueprintToMap';
import { requireLevelConstraints } from '../src/lib/game/level/levelConstraints';
import { generateProceduralBlueprint } from '../src/lib/game/level/proceduralBlueprint';
import { validateAuthoredTileGrid } from '../src/lib/game/level/validateAuthoredTileGrid';
import { validateBlueprintAgainstConstraints } from '../src/lib/game/level/blueprintValidator';
import { SUNLESS_CITADEL_VARIANT_A } from '../src/lib/data/maps/sunless-citadel/variant-a';
import type { LevelBlueprint } from '../src/lib/game/types';

const __dirname = dirname(fileURLToPath(import.meta.url));
const packageRoot = join(__dirname, '..');

const SCENARIO_ID = 'sunless-citadel';
const VARIANT_ID = 'a';

function main(): void {
    const constraints = requireLevelConstraints(SCENARIO_ID);

    const manifestLevels = [
        'town_oakhurst',
        'ravine_approach',
        'citadel_l1',
        'citadel_l2',
        'citadel_l3'
    ];

    const outDir = join(
        packageRoot,
        'src/lib/data/maps/sunless-citadel/tiles/variant-a'
    );
    mkdirSync(outDir, { recursive: true });

    const layoutPositions: Record<string, Record<string, { x: number; y: number }>> = {};

    for (const levelId of manifestLevels) {
        const staticBlueprint = SUNLESS_CITADEL_VARIANT_A[levelId];
        if (!staticBlueprint) {
            throw new Error(`Missing blueprint for ${levelId}`);
        }
        const { authoredTileGrid: _ignored, ...withoutTiles } = staticBlueprint;
        let blueprint: LevelBlueprint = withoutTiles;
        let baked = bakeAuthoredTileGrid(blueprint, constraints);
        let tileValidation = validateAuthoredTileGrid(blueprint, constraints, baked);

        if (!tileValidation.ok) {
            const layoutBlueprint = generateProceduralBlueprint(
                constraints,
                levelId,
                SCENARIO_ID,
                1
            );
            blueprint = { ...withoutTiles, rooms: layoutBlueprint.rooms };
            baked = bakeAuthoredTileGrid(blueprint, constraints);
            tileValidation = validateAuthoredTileGrid(blueprint, constraints, baked);
        }

        layoutPositions[levelId] = Object.fromEntries(
            blueprint.rooms.map((r) => [r.id, { x: r.x, y: r.y }])
        );

        const bpValidation = validateBlueprintAgainstConstraints(blueprint, constraints);
        if (!bpValidation.ok) {
            throw new Error(
                `${levelId} blueprint invalid: ${bpValidation.issues.map((i) => i.message).join('; ')}`
            );
        }
        if (!tileValidation.ok) {
            throw new Error(
                `${levelId} tiles invalid: ${tileValidation.issues.map((i) => i.message).join('; ')}`
            );
        }
        const path = join(outDir, `${levelId}.json`);
        writeFileSync(path, `${JSON.stringify(baked, null, 2)}\n`);
        console.log(`Wrote ${path} (${baked.width}x${baked.height})`);
    }
    const layoutPath = join(outDir, 'layout-positions.json');
    writeFileSync(layoutPath, `${JSON.stringify(layoutPositions, null, 2)}\n`);
    console.log(`Wrote ${layoutPath} (sync room x/y in variant-a.ts)`);
    console.log(`Done. Attach tiles in variant-a.ts for variant "${VARIANT_ID}".`);
}

main();
