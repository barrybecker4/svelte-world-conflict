import tsParser from '@typescript-eslint/parser';

const gameCoreImportMessage =
    '@dnd/game-core is pure game logic: use relative imports within the package, not $lib, SvelteKit, or app packages.';

const appGamePurityMessage =
    'src/lib/game is pure rules: no Svelte, shared-ui, $app/$env, or $lib/{client,components,server}. Prefer multiplayer-framework/shared for shared utilities.';

const appGamePackages = [
    'world-conflict',
    'galactic-conflict',
    'tank-battle',
    'space-war',
    'into-the-singularity',
    'babble',
    'fermi-showdown',
    'sudoku-race',
    'matchwise',
    'boggle'
];

export default [
    {
        ignores: [
            '**/node_modules/**',
            '**/dist/**',
            '**/.svelte-kit/**',
            '**/.wrangler/**',
            '**/build/**',
            '**/storybook-static/**'
        ]
    },
    {
        files: ['packages/dnd-game-core/src/**/*.{ts,js}'],
        languageOptions: {
            parser: tsParser,
            parserOptions: {
                ecmaVersion: 'latest',
                sourceType: 'module'
            }
        },
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    paths: [
                        {
                            name: 'svelte',
                            message: gameCoreImportMessage
                        },
                        {
                            name: 'svelte/store',
                            message: gameCoreImportMessage
                        },
                        {
                            name: 'multiplayer-framework',
                            message: gameCoreImportMessage
                        },
                        {
                            name: 'shared-ui',
                            message: gameCoreImportMessage
                        }
                    ],
                    patterns: [
                        {
                            group: ['$lib', '$lib/*'],
                            message: gameCoreImportMessage
                        },
                        {
                            group: ['$app', '$app/*'],
                            message: gameCoreImportMessage
                        },
                        {
                            group: ['$env', '$env/*'],
                            message: gameCoreImportMessage
                        },
                        {
                            group: ['multiplayer-framework/*'],
                            message: gameCoreImportMessage
                        },
                        {
                            group: ['shared-ui/*'],
                            message: gameCoreImportMessage
                        }
                    ]
                }
            ]
        }
    },
    {
        files: appGamePackages.map(pkg => `packages/${pkg}/src/lib/game/**/*.{ts,js}`),
        ignores: ['**/src/lib/game/rendering/**'],
        languageOptions: {
            parser: tsParser,
            parserOptions: {
                ecmaVersion: 'latest',
                sourceType: 'module'
            }
        },
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    paths: [
                        {
                            name: 'svelte',
                            message: appGamePurityMessage
                        },
                        {
                            name: 'svelte/store',
                            message: appGamePurityMessage
                        },
                        {
                            name: 'shared-ui',
                            message: appGamePurityMessage
                        },
                        {
                            name: 'multiplayer-framework/server',
                            message: appGamePurityMessage
                        },
                        {
                            name: 'multiplayer-framework/client',
                            message: appGamePurityMessage
                        }
                    ],
                    patterns: [
                        {
                            group: ['svelte/*'],
                            message: appGamePurityMessage
                        },
                        {
                            group: ['shared-ui/*'],
                            message: appGamePurityMessage
                        },
                        {
                            group: ['$app', '$app/*'],
                            message: appGamePurityMessage
                        },
                        {
                            group: ['$env', '$env/*'],
                            message: appGamePurityMessage
                        },
                        {
                            group: ['$lib/client', '$lib/client/*'],
                            message: appGamePurityMessage
                        },
                        {
                            group: ['$lib/components', '$lib/components/*'],
                            message: appGamePurityMessage
                        },
                        {
                            group: ['$lib/server', '$lib/server/*'],
                            message: appGamePurityMessage
                        }
                    ]
                }
            ]
        }
    }
];
