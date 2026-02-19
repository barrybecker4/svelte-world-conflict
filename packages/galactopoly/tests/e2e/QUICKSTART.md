# E2E Tests Quick Start Guide

## Prerequisites

E2E tests require:

1. **WebSocket worker** running (multiplayer-framework). From repo root:

    ```bash
    npx wrangler dev
    ```

    (run from `packages/multiplayer-framework/src/worker` or use the project's dev:full / worker script if available)

2. **Galactopoly app** and **KV** for local dev. From repo root:

    ```bash
    npm run dev:wrangler -w galactopoly
    ```

    Or run the app and worker separately so Playwright can start them via `playwright.config.ts` (config starts `npm run dev` and wrangler when not reusing existing server).

3. **Playwright browsers** installed:

    ```bash
    cd packages/galactopoly
    npx playwright install
    ```

## Running Tests

### Run all tests

```bash
npm run test:e2e -w galactopoly
```

Or from `packages/galactopoly`:

```bash
npm run test:e2e
```

### Run with visual feedback (headed)

```bash
npm run test:e2e:headed -w galactopoly
```

### Run in debug mode

```bash
npm run test:e2e:debug -w galactopoly
```

### Run a specific spec

```bash
npx playwright test tests/e2e/game.spec.ts
```

## Debugging Failed Tests

1. **Screenshots**: Failed tests capture screenshots in `test-results/`.

2. **HTML report**:

    ```bash
    npx playwright show-report
    ```

3. **Trace** (detailed recording):

    ```bash
    npx playwright test --trace on
    ```

4. **Slow motion** (headed):

    ```bash
    npx playwright test --headed --slow-mo=1000
    ```
