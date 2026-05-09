/**
 * Rune-first weekly-budget draft for `AllocatePage`. Encapsulates:
 *  - Local draft (`budget`) and whether the user has touched it.
 *  - Debounced save with overlap protection (`isSaving`, `saveAgainAfterCurrent`).
 *  - Post-submit acknowledgement: when the action response carries no fresh game state, hold
 *    syncing from the company until the store reflects the saved values.
 *  - "Saved" indicator with auto-clear timer.
 *  - Pre-paint sync from `company.weeklyBudget` when the user is not editing, so sliders
 *    never flash all-zero on first paint or company changes.
 */

import type { Company, GameStateData, WeeklyBudget } from '$lib/game/types';
import type { UpdateGameStateMeta } from '$lib/stores/gameState';
import { logger } from 'multiplayer-framework/shared';
import { normalizeBudgetPercentages, weeklyBudgetEquals } from '$lib/client/allocateHelpers';
import { setOnboardingProgress } from '$lib/client/feedback/onboardingProgress';

export const BUDGET_SAVE_DEBOUNCE_MS = 500;
export const SAVED_INDICATOR_MS = 2000;

const EMPTY_BUDGET: WeeklyBudget = {
    rdPercent: 0,
    marketingPercent: 0,
    engineeringPercent: 0,
    manufacturingPercent: 0,
    aiPayrollPercent: 0,
    hiringPlan: {
        humans: 0,
        aiAssistants: 0,
        aiWorkers: 0,
        aiManagers: 0,
        aiExecutives: 0
    },
    investmentOrders: []
};

function cloneBudget(b: WeeklyBudget): WeeklyBudget {
    return JSON.parse(JSON.stringify(b)) as WeeklyBudget;
}

function withDefaultedAiPayroll(wb: WeeklyBudget): WeeklyBudget {
    return { ...wb, aiPayrollPercent: wb.aiPayrollPercent ?? 0 };
}

export interface BudgetDraftContext {
    getCompany: () => Company | null | undefined;
    getGameId: () => string | undefined;
    getPlayerId: () => string | null;
    /** Wraps `updateGameState` with the current player/game id so we don't pass them through. */
    applyServerState: (state: GameStateData, meta?: UpdateGameStateMeta) => void;
}

export function createWeeklyBudgetDraft(ctx: BudgetDraftContext) {
    let budget = $state<WeeklyBudget>(cloneBudget(EMPTY_BUDGET));
    let isSaving = $state(false);
    let showSaved = $state(false);
    let hasUserModified = $state(false);
    let justSubmitted = $state(false);
    let pendingBudgetAck = $state<WeeklyBudget | null>(null);
    let lastCompanyId = $state<string | null>(null);

    let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    let savedIndicatorClearTimer: ReturnType<typeof setTimeout> | null = null;
    let saveAgainAfterCurrent = false;

    const company = $derived(ctx.getCompany() ?? null);

    /**
     * Pre-paint sync of the draft from server `company.weeklyBudget` when the user is not editing.
     * Triggers on initial mount, on company id change, and on incoming WebSocket ticks (provided
     * we are not in the middle of an ack hold).
     */
    $effect.pre(() => {
        if (!company) return;
        const id = company.id;
        const shouldSync =
            lastCompanyId === null ||
            lastCompanyId !== id ||
            (!hasUserModified && !justSubmitted && !pendingBudgetAck);
        if (!shouldSync) return;
        budget = withDefaultedAiPayroll(company.weeklyBudget);
        lastCompanyId = id;
        hasUserModified = false;
    });

    /**
     * When the action response lacked a fresh game state, hold our local draft until the company
     * snapshot in the store catches up; then release the hold so future ticks merge in normally.
     */
    $effect(() => {
        if (!pendingBudgetAck || !company) return;
        const wb = withDefaultedAiPayroll(company.weeklyBudget);
        if (weeklyBudgetEquals(wb, pendingBudgetAck)) {
            pendingBudgetAck = null;
            justSubmitted = false;
            hasUserModified = false;
        }
    });

    /**
     * Use live server budget for downstream projections while the user is not editing — keeps
     * derived values stable until $effect.pre has copied weeklyBudget into the local draft.
     */
    const budgetForProjection = $derived<WeeklyBudget>(
        company && !hasUserModified && !justSubmitted && !pendingBudgetAck
            ? withDefaultedAiPayroll(company.weeklyBudget)
            : budget
    );

    const allocatedPercent = $derived(
        budget.rdPercent + budget.marketingPercent + budget.engineeringPercent + budget.manufacturingPercent
    );

    const reservePercent = $derived(Math.max(0, 100 - allocatedPercent));

    function clearSavedIndicatorTimer(): void {
        if (savedIndicatorClearTimer == null) return;
        clearTimeout(savedIndicatorClearTimer);
        savedIndicatorClearTimer = null;
    }

    function showSavedBriefly(): void {
        clearSavedIndicatorTimer();
        showSaved = true;
        savedIndicatorClearTimer = setTimeout(() => {
            showSaved = false;
            savedIndicatorClearTimer = null;
        }, SAVED_INDICATOR_MS);
    }

    function clearSaveDebounce(): void {
        if (saveDebounceTimer == null) return;
        clearTimeout(saveDebounceTimer);
        saveDebounceTimer = null;
    }

    function scheduleDebouncedSave(): void {
        clearSaveDebounce();
        saveDebounceTimer = setTimeout(() => {
            saveDebounceTimer = null;
            void flushSave();
        }, BUDGET_SAVE_DEBOUNCE_MS);
    }

    function onChange(): void {
        hasUserModified = true;
        showSaved = false;
        clearSavedIndicatorTimer();
        justSubmitted = false;
        pendingBudgetAck = null;
        if (isSaving) saveAgainAfterCurrent = true;
        scheduleDebouncedSave();
    }

    function normalize(): void {
        if (allocatedPercent <= 100) return;
        budget = normalizeBudgetPercentages(budget);
    }

    async function flushSave(): Promise<void> {
        const c = company;
        const gameId = ctx.getGameId();
        const playerId = ctx.getPlayerId();
        if (!c || !gameId || !playerId || c.status !== 'active') return;

        if (isSaving) {
            saveAgainAfterCurrent = true;
            return;
        }

        const sumFour =
            budget.rdPercent + budget.marketingPercent + budget.engineeringPercent + budget.manufacturingPercent;
        if (sumFour > 100) {
            budget = normalizeBudgetPercentages(budget);
        }

        isSaving = true;
        try {
            const payload = cloneBudget(budget);
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'budget_update', playerId, data: payload })
            });
            const body = (await response.json().catch(() => ({}))) as {
                error?: string;
                gameState?: GameStateData;
                lastUpdateAt?: number;
            };
            if (!response.ok) {
                const message = body?.error ?? `Request failed (${response.status})`;
                throw new Error(message);
            }
            if (gameId) setOnboardingProgress(gameId, { hasSetFirstBudget: true });
            if (body.gameState) {
                const lastUpdateAt =
                    typeof body.lastUpdateAt === 'number' && Number.isFinite(body.lastUpdateAt)
                        ? body.lastUpdateAt
                        : undefined;
                ctx.applyServerState(body.gameState, {
                    ...(lastUpdateAt !== undefined ? { lastUpdateAt } : {}),
                    forceApply: true
                });
                pendingBudgetAck = null;
                justSubmitted = false;
                hasUserModified = false;
            } else {
                justSubmitted = true;
                pendingBudgetAck = cloneBudget(budget);
            }
            showSavedBriefly();
        } catch (error) {
            logger.error('Error saving budget:', error);
            const message =
                error instanceof Error ? error.message : 'Failed to update budget. Please try again.';
            alert(message);
        } finally {
            isSaving = false;
            if (saveAgainAfterCurrent) {
                saveAgainAfterCurrent = false;
                void flushSave();
            }
        }
    }

    /**
     * Best-effort flush on unmount: only if the user changed something and the company is active.
     * Skipped while a save is already in flight (the inflight save will pick up `saveAgainAfterCurrent`).
     */
    function flushOnUnmountIfDirty(): void {
        clearSaveDebounce();
        clearSavedIndicatorTimer();
        const c = company;
        if (!hasUserModified || !ctx.getGameId() || !ctx.getPlayerId() || c?.status !== 'active') return;
        if (isSaving) return;
        void flushSave();
    }

    return {
        get budget() {
            return budget;
        },
        set budget(value: WeeklyBudget) {
            budget = value;
        },
        get budgetForProjection() {
            return budgetForProjection;
        },
        get allocatedPercent() {
            return allocatedPercent;
        },
        get reservePercent() {
            return reservePercent;
        },
        get isSaving() {
            return isSaving;
        },
        get showSaved() {
            return showSaved;
        },
        onChange,
        normalize,
        flushOnUnmountIfDirty
    };
}

export type WeeklyBudgetDraft = ReturnType<typeof createWeeklyBudgetDraft>;
