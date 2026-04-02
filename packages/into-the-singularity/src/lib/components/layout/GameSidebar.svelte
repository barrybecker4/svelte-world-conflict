<script lang="ts">
    import { FeedbackButton, AudioButton, IconButton } from 'shared-ui';
    import type { AudioSystem } from 'shared-ui';
    import BankruptcyIcon from '$lib/components/icons/BankruptcyIcon.svg?raw';

    type PageId = 'dashboard' | 'company' | 'allocate' | 'workforce' | 'research' | 'markets' | 'world' | 'events';

    interface Props {
        currentPage: PageId;
        onPageChange: (page: PageId) => void;
        onOpenDeals: () => void;
        showLeaveActions: boolean;
        showBankruptcyButton: boolean;
        onLeave: () => void;
        onDeclareBankruptcy: () => void;
        isDeclaringBankruptcy: boolean;
        onOpenFeedback: () => void;
        onShowInstructions?: () => void;
        audioSystem: AudioSystem;
        playClick?: () => void;
        /** When the match has ended; shows a link to the full post-game recap. */
        showRecapLink?: boolean;
        onOpenRecap?: () => void;
    }

    let {
        currentPage,
        onPageChange,
        onOpenDeals,
        showLeaveActions,
        showBankruptcyButton,
        onLeave,
        onDeclareBankruptcy,
        isDeclaringBankruptcy,
        onOpenFeedback,
        onShowInstructions,
        audioSystem,
        playClick,
        showRecapLink = false,
        onOpenRecap
    }: Props = $props();

    const pages: { id: PageId; label: string }[] = [
        { id: 'dashboard', label: 'Dashboard' },
        { id: 'company', label: 'Companies' },
        { id: 'allocate', label: 'Allocate' },
        { id: 'workforce', label: 'Workforce' },
        { id: 'research', label: 'Research' },
        { id: 'markets', label: 'Markets' },
        { id: 'world', label: 'World' }
    ];
</script>

<div class="w-52 shrink-0 border-r border-gray-700 bg-gray-800 px-3 pt-2 pb-3">
    <nav class="space-y-2">
        <div class="mb-1.5 text-xs font-semibold uppercase text-gray-500">Navigation</div>
        {#each pages as { id, label }}
            <button
                type="button"
                onclick={() => {
                    playClick?.();
                    onPageChange(id);
                }}
                class="block w-full rounded px-2 py-1.5 text-left transition-colors {currentPage === id
                    ? 'bg-gray-700 text-blue-400'
                    : 'text-white hover:bg-gray-700'}"
                aria-current={currentPage === id ? 'page' : undefined}
            >
                {label}
            </button>
        {/each}
        <button
            type="button"
            onclick={() => {
                playClick?.();
                onOpenDeals();
            }}
            class="block w-full rounded px-2 py-1.5 text-left text-white transition-colors hover:bg-gray-700"
        >
            Deals
        </button>
        <button
            type="button"
            onclick={() => {
                playClick?.();
                onPageChange('events');
            }}
            class="block w-full rounded px-2 py-1.5 text-left transition-colors {currentPage === 'events'
                ? 'bg-gray-700 text-blue-400'
                : 'text-white hover:bg-gray-700'}"
            aria-current={currentPage === 'events' ? 'page' : undefined}
        >
            Events
        </button>
        {#if showRecapLink && onOpenRecap}
            <button
                type="button"
                onclick={() => {
                    playClick?.();
                    onOpenRecap();
                }}
                class="block w-full rounded px-2 py-1.5 text-left text-amber-200/95 transition-colors hover:bg-gray-700 hover:text-amber-100"
            >
                Recap
            </button>
        {/if}

        <div class="nav-actions-row mt-3 border-t border-gray-700 pt-3">
            {#if showLeaveActions}
                <button
                    class="leave-button"
                    onclick={() => {
                        playClick?.();
                        onLeave();
                    }}
                >
                    Leave
                </button>
            {/if}
            {#if showBankruptcyButton}
                <button
                    class="bankrupt-button"
                    title="Declare bankruptcy (quit playing)"
                    onclick={() => {
                        playClick?.();
                        onDeclareBankruptcy();
                    }}
                    disabled={isDeclaringBankruptcy}
                    aria-label="Declare bankruptcy"
                >
                    <span class="bankruptcy-icon" aria-hidden="true">{@html BankruptcyIcon}</span>
                </button>
            {/if}

            <div class="shrink-0">
                <AudioButton {audioSystem} />
            </div>
            <div class="shrink-0">
                <FeedbackButton onclick={() => { playClick?.(); onOpenFeedback(); }} />
            </div>
            {#if onShowInstructions}
                <div class="shrink-0">
                    <IconButton title="Instructions" onclick={() => { playClick?.(); onShowInstructions(); }}>❓</IconButton>
                </div>
            {/if}
        </div>
    </nav>
</div>

<style>
    .bankrupt-button {
        padding: 0.25rem;
        border-radius: 0.375rem;
        background-color: #dc2626;
        color: white;
        border: none;
        cursor: pointer;
        transition: all 0.2s;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 2rem;
        height: 2rem;
        flex: 0 0 auto;
    }

    .bankrupt-button:hover {
        background-color: #b91c1c;
        transform: translateY(-1px);
        box-shadow: 0 4px 8px rgba(220, 38, 38, 0.35);
    }

    .bankrupt-button:active {
        transform: translateY(0);
    }

    .bankrupt-button:disabled {
        background-color: #475569;
        color: #94a3b8;
        cursor: not-allowed;
        opacity: 0.6;
        transform: none;
        box-shadow: none;
    }

    .bankruptcy-icon {
        display: inline-flex;
        width: 100%;
        height: 100%;
    }

    .bankruptcy-icon :global(svg) {
        width: 100%;
        height: 100%;
        display: block;
    }

    .nav-actions-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
    }

    .shrink-0 {
        flex: 0 0 auto;
    }

    .leave-button {
        flex: 1;
        padding: 0.5rem 1rem;
        border-radius: 0.375rem;
        background-color: #2563eb;
        color: white;
        border: none;
        cursor: pointer;
        font-weight: 600;
        transition: all 0.2s;
    }

    .leave-button:hover {
        background-color: #1d4ed8;
        transform: translateY(-1px);
        box-shadow: 0 4px 8px rgba(37, 99, 235, 0.35);
    }

    .leave-button:active {
        transform: translateY(0);
    }
</style>
