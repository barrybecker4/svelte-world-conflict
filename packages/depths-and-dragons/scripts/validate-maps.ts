/**
 * CI check: static blueprints and authored tile grids satisfy constraints.
 *   npm run validate:maps -w depths-and-dragons
 */
import { listMapBankScenarios, validateStaticMapBank } from '@dnd/game-core/level/generation/mapBank';
import { validateAllStaticBlueprintMonsters } from '@dnd/game-core/monsters/monsterCompendium';

function main(): void {
    const errors: string[] = [];

    const compendiumResult = validateAllStaticBlueprintMonsters();
    if (!compendiumResult.ok) {
        errors.push(...compendiumResult.errors);
    }

    for (const scenarioId of listMapBankScenarios()) {
        const result = validateStaticMapBank(scenarioId);
        if (!result.ok) {
            errors.push(...result.errors);
        }
    }

    if (errors.length > 0) {
        console.error('Map validation failed:\n' + errors.map((e) => `  - ${e}`).join('\n'));
        process.exit(1);
    }
    console.log('All static maps and tile grids validated.');
}

main();
