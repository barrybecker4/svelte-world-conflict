import tsParser from '@typescript-eslint/parser';

const gameCoreImportMessage =
    '@dnd/game-core is pure game logic: use relative imports within the package, not $lib, SvelteKit, or app packages.';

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
    }
];
