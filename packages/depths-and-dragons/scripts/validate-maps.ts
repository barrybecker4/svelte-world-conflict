/**
 * CI check: static blueprints and authored tile grids satisfy constraints.
 *   npm run validate:maps -w depths-and-dragons
 */
import { listMapBankScenarios, validateStaticMapBank } from '../src/lib/game/level/mapBank';
import { requireLevelConstraints } from '../src/lib/game/level/levelConstraints';
import { validateBlueprintAgainstConstraints } from '../src/lib/game/level/blueprintValidator';

function main(): void {
    const errors: string[] = [];

    for (const scenarioId of listMapBankScenarios()) {
        const constraints = requireLevelConstraints(scenarioId);
        const result = validateStaticMapBank(scenarioId, (blueprint) =>
            validateBlueprintAgainstConstraints(blueprint, constraints)
        );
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
