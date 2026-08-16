import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';
import { fileURLToPath } from 'url';
import path from 'path';

const packageRoot = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));

export type ExtraWebServer = {
    command: string;
    url: string;
    cwd?: string;
    timeout?: number;
};

function resolveReuseExistingServer(options: PlaywrightGameConfig): boolean {
    if (process.env.E2E_REUSE_SERVERS === 'true') return true;
    if (process.env.E2E_REUSE_SERVERS === 'false') return false;
    return options.reuseExistingServer ?? !process.env.CI;
}

export type PlaywrightGameConfig = {
    testDir?: string;
    port?: number;
    devCommand?: string;
    devServerEnv?: Record<string, string>;
    /** When false, always start a fresh dev server (needed when routes/env must match globalSetup). */
    reuseExistingServer?: boolean;
    /** Timeout for the primary dev server to become ready (ms). */
    devServerTimeout?: number;
    workers?: number;
    extraWebServers?: ExtraWebServer[];
    globalSetup?: string;
    globalTeardown?: string;
    grep?: RegExp;
};

export function createPlaywrightConfig(options: PlaywrightGameConfig = {}): PlaywrightTestConfig {
    const port = options.port ?? 5173;
    const baseURL = `http://localhost:${port}`;
    const testDir = options.testDir ?? './tests/e2e';
    const workers = options.workers ?? (process.env.CI ? 1 : 1);
    const globalTeardown = options.globalTeardown ?? path.join(packageRoot, 'src/global-teardown.ts');
    const globalSetup = options.globalSetup;
    const reuseExistingServer = resolveReuseExistingServer(options);
    const devServerTimeout = options.devServerTimeout ?? 120 * 1000;

    const webServer: PlaywrightTestConfig['webServer'] = [
        {
            command: options.devCommand ?? 'npm run dev',
            url: baseURL,
            reuseExistingServer,
            timeout: devServerTimeout,
            stdout: 'pipe',
            stderr: 'pipe',
            env: {
                ...options.devServerEnv,
                // Games that read PW_E2E can disable Vite HMR so mid-test reloads
                // (playwright-report / shared-ui watch) do not wipe client state.
                PW_E2E: '1'
            }
        },
        {
            command: 'npx wrangler dev',
            cwd: '../multiplayer-framework/src/worker',
            url: 'http://localhost:8787/health',
            reuseExistingServer,
            timeout: 120 * 1000,
            stdout: 'pipe',
            stderr: 'pipe'
        },
        ...(options.extraWebServers ?? []).map(server => ({
            command: server.command,
            url: server.url,
            cwd: server.cwd,
            reuseExistingServer,
            timeout: server.timeout ?? 120 * 1000,
            stdout: 'pipe' as const,
            stderr: 'pipe' as const
        }))
    ];

    const reporter: PlaywrightTestConfig['reporter'] = process.env.CI
        ? [['github'], ['html', { open: 'never' }]]
        : [['html', { open: 'always' }]];

    return defineConfig({
        testDir,
        globalSetup,
        globalTeardown,
        fullyParallel: true,
        forbidOnly: !!process.env.CI,
        retries: process.env.CI ? 2 : 0,
        workers,
        reporter,
        grep: options.grep,
        use: {
            baseURL,
            trace: 'on-first-retry',
            screenshot: 'only-on-failure'
        },
        projects: [
            {
                name: 'chromium',
                use: { ...devices['Desktop Chrome'] }
            }
        ],
        webServer
    });
}

export function createProductionPlaywrightConfig(
    defaultBaseUrl: string,
    testDir: string = './tests/e2e'
): PlaywrightTestConfig {
    const baseURL =
        process.env.BASE_URL ||
        process.env.PAGES_URL ||
        (process.env.PAGES_PROJECT ? `https://${process.env.PAGES_PROJECT}.pages.dev` : undefined) ||
        defaultBaseUrl;

    const packageRoot = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));

    const reportDir = process.env.PROD_E2E_REPORT_DIR;
    const prodMatrix = process.env.PROD_E2E === '1';

    let reporter: PlaywrightTestConfig['reporter'];
    if (prodMatrix) {
        reporter = [['list'], ['html', { open: 'never', outputFolder: reportDir || 'playwright-report' }]];
        if (reportDir) {
            reporter = [
                ['list'],
                ['html', { open: 'never', outputFolder: reportDir }],
                ['json', { outputFile: `${reportDir}/results.json` }]
            ];
        }
    } else if (process.env.CI) {
        reporter = [['github'], ['html', { open: 'never' }]];
    } else {
        reporter = [['html', { open: 'always' }]];
    }

    return defineConfig({
        testDir,
        globalTeardown: path.join(packageRoot, 'src/global-teardown.ts'),
        fullyParallel: true,
        forbidOnly: !!process.env.CI,
        retries: process.env.CI ? 2 : 0,
        workers: 1,
        reporter,
        use: {
            baseURL,
            trace: 'on-first-retry',
            screenshot: 'only-on-failure'
        },
        projects: [
            {
                name: 'chromium',
                use: { ...devices['Desktop Chrome'] }
            }
        ]
    });
}
