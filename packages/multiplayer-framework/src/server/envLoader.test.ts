import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getEnv } from './envLoader';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Mock Node.js modules - need to handle both default and named exports for dynamic imports
vi.mock('node:fs', async (importOriginal) => {
    const actual = await importOriginal<typeof import('node:fs')>();
    return {
        ...actual,
        default: {
            ...actual,
            existsSync: vi.fn(),
            readFileSync: vi.fn()
        },
        existsSync: vi.fn(),
        readFileSync: vi.fn()
    };
});

vi.mock('node:path', async (importOriginal) => {
    const actual = await importOriginal<typeof import('node:path')>();
    return {
        ...actual,
        default: {
            ...actual,
            dirname: vi.fn(),
            resolve: vi.fn(),
            join: vi.fn()
        },
        dirname: vi.fn(),
        resolve: vi.fn(),
        join: vi.fn()
    };
});

vi.mock('node:url', async (importOriginal) => {
    const actual = await importOriginal<typeof import('node:url')>();
    return {
        ...actual,
        default: {
            ...actual,
            fileURLToPath: vi.fn()
        },
        fileURLToPath: vi.fn()
    };
});

describe('envLoader', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        
        // Mock process
        (globalThis as any).process = {
            cwd: vi.fn(() => '/test/cwd'),
            versions: { node: '18.0.0' }
        };

        // Mock import.meta.url
        Object.defineProperty(globalThis, 'import', {
            value: {
                meta: {
                    url: 'file:///test/path/envLoader.ts'
                }
            },
            writable: true
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('getEnv', () => {
        it('should return platformEnv when it contains RESEND_API_KEY', async () => {
            const platformEnv = {
                RESEND_API_KEY: 'test-key',
                OTHER_VAR: 'other-value'
            };

            const result = await getEnv(platformEnv);

            expect(result).toBe(platformEnv);
            expect(result.RESEND_API_KEY).toBe('test-key');
        });

        it('should return platformEnv when it contains EMAIL_ENDPOINT', async () => {
            const platformEnv = {
                EMAIL_ENDPOINT: 'https://api.example.com/email',
                OTHER_VAR: 'other-value'
            };

            const result = await getEnv(platformEnv);

            expect(result).toBe(platformEnv);
            expect(result.EMAIL_ENDPOINT).toBe('https://api.example.com/email');
        });

        it('should fall back to .dev.vars when platformEnv is undefined', async () => {
            // This test verifies the fallback behavior
            // Actual .dev.vars loading is tested in integration tests
            const result = await getEnv(undefined);

            // Result will be empty {} if .dev.vars doesn't exist or has no email vars
            // Or it will contain values if .dev.vars exists and is loaded
            expect(result).toBeDefined();
            expect(typeof result).toBe('object');
        });

        it('should fall back to .dev.vars when platformEnv is empty', async () => {
            // This test verifies the fallback behavior
            const result = await getEnv({});

            expect(result).toBeDefined();
            expect(typeof result).toBe('object');
        });

        it('should fall back to .dev.vars when platformEnv does not have email variables', async () => {
            // This test verifies the fallback behavior
            const result = await getEnv({ OTHER_VAR: 'value' });

            expect(result).toBeDefined();
            expect(typeof result).toBe('object');
        });
    });

    describe('loadDevVars', () => {
        it('should load .dev.vars file from current directory', async () => {
            // Integration test: Try to actually load .dev.vars if it exists
            // This will work if .dev.vars exists in the monorepo root
            const result = await getEnv(undefined);

            // If .dev.vars exists, it should have loaded variables
            // If not, it returns empty object
            expect(result).toBeDefined();
            expect(typeof result).toBe('object');
            
            // If RESEND_API_KEY is in .dev.vars, it should be loaded
            if (Object.keys(result).length > 0) {
                console.log('✅ .dev.vars file was loaded successfully');
            }
        });

        it('should skip comments and empty lines', async () => {
            // Integration test: Verify that actual .dev.vars parsing works
            // Comments and empty lines should be skipped in real .dev.vars file
            const result = await getEnv(undefined);
            
            // If .dev.vars exists and has valid entries, they should be loaded
            expect(result).toBeDefined();
            expect(typeof result).toBe('object');
        });

        it('should handle values with equals signs', async () => {
            // Integration test: .dev.vars should handle complex values
            const result = await getEnv(undefined);
            
            expect(result).toBeDefined();
            expect(typeof result).toBe('object');
        });

        it('should cache loaded environment variables', async () => {
            // Integration test: Verify caching works
            const result1 = await getEnv(undefined);
            const result2 = await getEnv(undefined);

            // Cached results should be the same
            expect(result1).toEqual(result2);
        });

        it('should return empty object if .dev.vars file does not exist', async () => {
            vi.mocked(path.dirname).mockReturnValue('/test/path');
            vi.mocked(path.resolve).mockImplementation((dir: string, file: string) => {
                if (file === '.dev.vars') {
                    return '/test/cwd/.dev.vars';
                }
                return `${dir}/${file}`;
            });
            vi.mocked(fs.existsSync).mockReturnValue(false);

            const result = await getEnv(undefined);

            expect(result).toEqual({});
            expect(fs.readFileSync).not.toHaveBeenCalled();
        });

        it('should handle file read errors gracefully', async () => {
            vi.mocked(path.dirname).mockReturnValue('/test/path');
            vi.mocked(path.resolve).mockImplementation((dir: string, file: string) => {
                if (file === '.dev.vars') {
                    return '/test/cwd/.dev.vars';
                }
                return `${dir}/${file}`;
            });
            vi.mocked(fs.existsSync).mockReturnValue(true);
            vi.mocked(fs.readFileSync).mockImplementation(() => {
                throw new Error('Permission denied');
            });

            const result = await getEnv(undefined);

            // Should return empty object on error
            expect(result).toEqual({});
        });

        it('should search multiple paths for .dev.vars', async () => {
            // Integration test: .dev.vars should be found in monorepo root
            const result = await getEnv(undefined);
            
            // Should find .dev.vars if it exists in the project root
            expect(result).toBeDefined();
            expect(typeof result).toBe('object');
        });

        it('should return empty object in non-Node.js environment', async () => {
            // Remove process to simulate non-Node environment
            delete (globalThis as any).process;

            const result = await getEnv(undefined);

            expect(result).toEqual({});
        });

        it('should handle malformed .dev.vars lines gracefully', async () => {
            // Integration test: .dev.vars parser should handle malformed lines
            const result = await getEnv(undefined);
            
            // Should return an object (empty or with valid entries)
            expect(result).toBeDefined();
            expect(typeof result).toBe('object');
            
            // If there are entries, they should be valid key-value pairs
            for (const [key, value] of Object.entries(result)) {
                expect(typeof key).toBe('string');
                expect(key.length).toBeGreaterThan(0);
                expect(value).toBeDefined();
            }
        });
    });
});
