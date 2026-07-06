<script lang="ts">
    import { FeedbackButton, AudioButton, IconButton } from 'shared-ui';
    import type { AudioSystem } from 'shared-ui';
    import BankruptcyIcon from '$lib/components/icons/BankruptcyIcon.svg?raw';
    import {
        LayoutGrid,
        Building2,
        Landmark,
        Users,
        Microscope,
        ChartLine,
        Globe,
        Map,
        Handshake,
        Calendar,
        ScrollText
    } from 'lucide-svelte';

    type PageId =
        | 'dashboard'
        | 'company'
        | 'allocate'
        | 'workforce'
        | 'research'
        | 'markets'
        | 'world'
        | 'map'
        | 'events';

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

    type NavIcon =
        | typeof LayoutGrid
        | typeof Building2
        | typeof Landmark
        | typeof Users
        | typeof Microscope
        | typeof ChartLine
        | typeof Globe
        | typeof Map
        | typeof Handshake
        | typeof Calendar;

    type NavItem =
        | { kind: 'page'; id: PageId; label: string; icon: NavIcon }
        | { kind: 'deals'; label: string; icon: NavIcon };

    const navItems: NavItem[] = [
        { kind: 'page', id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
        { kind: 'page', id: 'company', label: 'Companies', icon: Building2 },
        { kind: 'page', id: 'allocate', label: 'Allocate', icon: Landmark },
        { kind: 'page', id: 'workforce', label: 'Workforce', icon: Users },
        { kind: 'page', id: 'research', label: 'Research', icon: Microscope },
        { kind: 'page', id: 'markets', label: 'Markets', icon: ChartLine },
        { kind: 'page', id: 'world', label: 'World', icon: Globe },
        { kind: 'page', id: 'map', label: 'Map', icon: Map },
        { kind: 'deals', label: 'Deals', icon: Handshake },
        { kind: 'page', id: 'events', label: 'Events', icon: Calendar }
    ];

    function navItemActive(item: NavItem): boolean {
        return item.kind === 'page' && currentPage === item.id;
    }

    function handleNavClick(item: NavItem) {
        playClick?.();
        if (item.kind === 'page') {
            onPageChange(item.id);
        } else {
            onOpenDeals();
        }
    }
</script>

<div class="sidebar-root shrink-0 border-r border-zinc-800 bg-zinc-950 px-2 pt-2 pb-3">
    <nav class="space-y-1">
        {#each navItems as item (item.kind === 'page' ? item.id : 'deals')}
            {@const Icon = item.icon}
            {@const active = navItemActive(item)}
            <button
                type="button"
                onclick={() => handleNavClick(item)}
                class="flex w-full items-center gap-2 rounded-r border-l-2 py-1.5 pr-2 pl-2.5 text-left text-sm transition-colors {active
                    ? 'border-emerald-400 text-emerald-400'
                    : 'border-transparent text-slate-400 hover:bg-zinc-800/80 hover:text-slate-300'}"
                aria-current={active ? 'page' : undefined}
            >
                <span class="inline-flex size-5 shrink-0 items-center justify-center" aria-hidden="true">
                    <Icon class="size-5 shrink-0" strokeWidth={1.75} />
                </span>
                <span>{item.label}</span>
            </button>
        {/each}
        {#if showRecapLink && onOpenRecap}
            <button
                type="button"
                onclick={() => {
                    playClick?.();
                    onOpenRecap();
                }}
                class="flex w-full items-center gap-2 rounded-r border-l-2 border-transparent py-1.5 pr-2 pl-2.5 text-left text-sm text-amber-200/95 transition-colors hover:bg-zinc-800/80 hover:text-amber-100"
            >
                <span class="inline-flex size-5 shrink-0 items-center justify-center" aria-hidden="true">
                    <ScrollText class="size-5 shrink-0" strokeWidth={1.75} />
                </span>
                <span>Recap</span>
            </button>
        {/if}

        <div class="nav-actions-row mt-3 border-t border-zinc-800 pt-3">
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
                <FeedbackButton
                    onclick={() => {
                        playClick?.();
                        onOpenFeedback();
                    }}
                />
            </div>
            {#if onShowInstructions}
                <div class="shrink-0">
                    <IconButton
                        title="Instructions"
                        onclick={() => {
                            playClick?.();
                            onShowInstructions();
                        }}>❓</IconButton
                    >
                </div>
            {/if}
        </div>
    </nav>
</div>

<style>
    .sidebar-root {
        width: 100%;
        min-width: 0;
        height: 100%;
        box-sizing: border-box;
    }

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
