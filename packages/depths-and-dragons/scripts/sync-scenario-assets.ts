/**
 * Copies canonical scenario cover images from dnd-game-core/data into static/scenarios.
 *
 *   npm run sync:scenario-assets -w depths-and-dragons
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    collectScenarioValidationErrors,
    gameCoreDataRoot,
    loadScenarioCatalog,
    scenarioIds
} from './lib/scenarioCatalog';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataRoot = gameCoreDataRoot(__dirname);
const staticScenariosDir = join(__dirname, '../static/scenarios');
const assetsDir = join(dataRoot, 'scenarios/assets');

function main(): void {
    const errors = collectScenarioValidationErrors(dataRoot);
    if (errors.length > 0) {
        console.error(
            'Cannot sync scenario assets:\n' + errors.map((e) => `  - ${e}`).join('\n')
        );
        process.exit(1);
    }

    mkdirSync(staticScenariosDir, { recursive: true });
    const catalog = loadScenarioCatalog(dataRoot);

    for (const id of scenarioIds(catalog)) {
        const src = join(assetsDir, `${id}.webp`);
        const dest = join(staticScenariosDir, `${id}.webp`);
        copyFileSync(src, dest);
        console.log(`Synced ${id}.webp`);
    }
}

main();
