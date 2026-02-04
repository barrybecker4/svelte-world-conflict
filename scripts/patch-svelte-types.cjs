/**
 * Ensures node_modules/svelte/types/index.d.ts is a TypeScript module so
 * "import ... from 'svelte'" does not trigger "File is not a module".
 * Idempotent: safe to run multiple times.
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const typesPath = path.join(root, 'node_modules', 'svelte', 'types', 'index.d.ts');

if (!fs.existsSync(typesPath)) {
    process.exit(0);
}

let content = fs.readFileSync(typesPath, 'utf8');
const marker = '\n// Make this file a module so TypeScript accepts it as the resolution target for `import ... from \'svelte\'`\nexport {};\n';

if (content.includes('// Make this file a module')) {
    process.exit(0);
}

const sourceMap = '\n//# sourceMappingURL=index.d.ts.map';
const insert = marker + sourceMap;
if (content.endsWith(sourceMap)) {
    content = content.slice(0, -sourceMap.length) + insert;
} else {
    content += marker;
}

fs.writeFileSync(typesPath, content);
