# TODO: Idle Timeout Warning System

## Background

PR #265 fixes the root cause of premature idle timeouts in Web Hockey and Tank Battle. However, a visible client warning/countdown before idle end was requested but not implemented due to complexity.

## Current Behavior

- Action idle timeout: 10 seconds without human gameplay actions
- Timeout fires immediately with "Match ended (idle)" message
- No advance warning to players

## Desired Behavior

Players should see a visible warning before the match ends due to inactivity, giving them a chance to resume play.

## Implementation Plan

### 1. Framework Changes (packages/multiplayer-framework)

**In `createTickRoomHost.ts`:**

Add idle warning threshold to `TickRoomIdleTimeout` interface:

```typescript
interface TickRoomIdleTimeout<TState, TAction> {
    // ... existing fields
    actionWarningMs?: number; // Optional warning threshold (e.g., 5000 for 5s warning)
}
```

Broadcast idle warning state:

```typescript
// In runTick() or applyIdleTimeoutIfNeeded()
if (policy?.actionWarningMs && lastHumanActionAt !== null) {
    const elapsed = t - lastHumanActionAt;
    const warningThreshold = policy.actionMs - policy.actionWarningMs;

    if (elapsed >= warningThreshold && elapsed < policy.actionMs) {
        const remaining = Math.ceil((policy.actionMs - elapsed) / 1000);
        // Broadcast { type: 'idleWarning', secondsRemaining: remaining }
        // OR: Add transient state to snapshot
    }
}
```

### 2. Game Configuration

**In `web-hockey/gameConstants.ts` and `tank-battle/gameConstants.ts`:**

```typescript
IDLE_ACTION_WARNING_MS: 5_000,  // Warn 5 seconds before timeout
```

**In room configs:**

```typescript
idleTimeout: {
    // ... existing config
    actionWarningMs: WEB_HOCKEY_CONSTANTS.IDLE_ACTION_WARNING_MS,
}
```

### 3. Client UI Changes

**Web Hockey (`WebHockeyGame.svelte`):**

Add warning banner to HUD (above puck, below scores):

```svelte
{#if idleWarningSeconds > 0}
    <div class="idle-warning" transition:fade>
        ⚠️ Match will end in {idleWarningSeconds}s due to inactivity — move your mallet!
    </div>
{/if}
```

Style as prominent, pulsing banner (orange/yellow, semi-transparent).

**Tank Battle (`GameHUD.svelte`):**

Similar warning in top-right corner or center overlay.

### 4. Testing

Add tests in `idleTimeout.test.ts`:

- Warning broadcasts at correct threshold
- Warning updates each second
- Warning clears when action received
- Timeout still fires after warning expires

### 5. Alternative: Audio Cue

Consider also adding an audio alert (beep or voice) at the warning threshold for accessibility.

## Estimated Effort

- Framework changes: ~2 hours
- Game UI updates: ~1 hour per game
- Testing: ~1 hour
- Total: ~5 hours

## Notes

- Warning should clear immediately when any action is received
- Consider separate presence timeout warning (less critical)
- May want different warning thresholds for different games based on action pace
