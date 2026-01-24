# E2E Tests Quick Start Guide

## First Time Setup

1. Install Playwright browsers:

```bash
cd packages/galactic-conflict
npx playwright install
```

## Running Tests

### Run all tests (recommended to start)

```bash
npm run test:e2e
```

### Run tests with visual feedback (watch the browser)

```bash
npx playwright test --headed
```

### Run tests in debug mode (step through each action)

```bash
npx playwright test --debug
```

### Run a specific test

```bash
npx playwright test tests/e2e/complete-game.spec.ts
```

## Debugging Failed Tests

If a test fails:

1. **Check the screenshot**: Failed tests automatically capture screenshots in `test-results/`

2. **View the HTML report**:

```bash
npx playwright show-report
```

3. **Run with trace** (detailed recording):

```bash
npx playwright test --trace on
```

4. **Run in slow motion** (easier to see what's happening):

```bash
npx playwright test --headed --slow-mo=1000
```

