<script lang="ts">
    import type { CharacterSheet } from '$lib/game/types';
    import CharacterPortrait from '$lib/components/CharacterPortrait.svelte';
    import SheetStatLine from '$lib/components/SheetStatLine.svelte';
    import { abilityEntries } from '$lib/game/ability/abilityLabels';
    import { formatItemLine } from '$lib/game/sheet/formatInventory';
    import { canCastSpell, formatSpellSlotDisplay, showsSpellList } from '$lib/game/spell/spellSlots';
    import SpellNameTooltip from '$lib/components/SpellNameTooltip.svelte';
    import FeatureNameTooltip from '$lib/components/FeatureNameTooltip.svelte';
    import {
        AC_TOOLTIP,
        CURRENCY_TOOLTIP,
        HP_TOOLTIP,
        LEVEL_TOOLTIP,
        xpStatTooltip
    } from '$lib/game/sheet/sheetStatTooltips';

    interface Props {
        sheet: CharacterSheet;
        emphasized?: boolean;
        fixedWidth?: boolean;
    }

    let { sheet, emphasized = false, fixedWidth = false }: Props = $props();

    const abilities = $derived(abilityEntries(sheet.abilities));
    const subtitle = $derived(
        [sheet.race, sheet.class, sheet.gender ?? 'Male'].join(' • ')
    );
    const levelValue = $derived(String(sheet.level));
    const currencyValue = $derived(`${sheet.gold} Gp • ${sheet.silver ?? 0} Sp`);
    const hpValue = $derived(`${sheet.hp.current}/${sheet.hp.max}`);
    const xpValue = $derived(String(sheet.xp ?? 0));
    const xpTooltip = $derived(xpStatTooltip(sheet.xp ?? 0, sheet.level));
    const nonCommonLanguages = $derived(
        (sheet.languages ?? ['Common']).filter((l) => l.toLowerCase() !== 'common')
    );
    const cantrips = $derived(sheet.spells.filter((s) => s.level === 0));
    const leveledSpells = $derived(sheet.spells.filter((s) => s.level > 0));
    const showSpells = $derived(showsSpellList(sheet));
    const showFeatures = $derived(
        (sheet.features?.length ?? 0) > 0 || nonCommonLanguages.length > 0
    );
</script>

<div
    class="rounded-lg border p-3 text-sm {emphasized
        ? 'border-amber-700/60 bg-amber-950/20'
        : 'border-stone-700 bg-stone-900/60'} {fixedWidth ? 'sheet-fixed-width' : ''}"
>
    <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
            <h3 class="font-semibold text-amber-100">{sheet.name}</h3>
            <p class="mt-0.5 text-xs text-stone-400">{subtitle}</p>
        </div>
        <CharacterPortrait
            race={sheet.race}
            charClass={sheet.class}
            gender={sheet.gender ?? 'Male'}
            characterName={sheet.name}
            size={48}
        />
    </div>

    <div class="mt-2 grid grid-cols-2 gap-3">
        <ul class="space-y-0.5">
            <SheetStatLine label="Level" value={levelValue} tooltip={LEVEL_TOOLTIP} />
            <SheetStatLine label="HP" value={hpValue} tooltip={HP_TOOLTIP} />
            <SheetStatLine label="AC" value={String(sheet.ac)} tooltip={AC_TOOLTIP} />
            <SheetStatLine label="XP" value={xpValue} tooltip={xpTooltip} />
            <SheetStatLine value={currencyValue} tooltip={CURRENCY_TOOLTIP} />
        </ul>
        <div>
            <p class="text-xs font-medium uppercase tracking-wide text-stone-500">Abilities</p>
            <ul class="mt-0.5 space-y-0.5 text-stone-300">
                {#each abilities as { label, score }}
                    <li class="flex justify-between gap-2">
                        <span>{label}</span>
                        <span class="tabular-nums text-stone-400">{score}</span>
                    </li>
                {/each}
            </ul>
        </div>
    </div>

    {#if sheet.inventory.length}
        <details class="group mt-2">
            <summary
                class="flex cursor-pointer list-none select-none items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-stone-500 [&::-webkit-details-marker]:hidden"
            >
                <span
                    class="inline-block w-3 shrink-0 text-[10px] text-stone-500 transition-transform group-open:rotate-90"
                    aria-hidden="true">▶</span>
                Gear
            </summary>
            <ul class="mt-0.5 list-inside list-disc space-y-0.5 text-stone-400">
                {#each sheet.inventory as item (item.id)}
                    <li>{formatItemLine(item)}</li>
                {/each}
            </ul>
        </details>
    {/if}

    {#if showSpells}
        <details class="group mt-2">
            <summary
                class="flex cursor-pointer list-none select-none items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-stone-500 [&::-webkit-details-marker]:hidden"
            >
                <span
                    class="inline-block w-3 shrink-0 text-[10px] text-stone-500 transition-transform group-open:rotate-90"
                    aria-hidden="true">▶</span>
                Spells
            </summary>
            {#if Object.keys(sheet.spellSlots?.byLevel ?? {}).length}
                <p class="mt-0.5 text-xs text-stone-500">
                    Slots:
                    {#each Object.entries(sheet.spellSlots.byLevel) as [lvl, slot]}
                        <span class="mr-2" title="{slot.used} used of {slot.max}">
                            {formatSpellSlotDisplay(lvl, slot)}
                        </span>
                    {/each}
                </p>
            {/if}
            {#if cantrips.length}
                <p class="mt-1 text-xs text-stone-500">Cantrips</p>
                <ul class="mt-0.5 list-inside list-disc space-y-0.5 text-stone-400">
                    {#each cantrips as spell (spell.id)}
                        <li>
                            <SpellNameTooltip {spell} />
                        </li>
                    {/each}
                </ul>
            {/if}
            {#if leveledSpells.length}
                <p class="mt-1 text-xs text-stone-500">Leveled</p>
                <ul class="mt-0.5 list-inside list-disc space-y-0.5 text-stone-400">
                    {#each leveledSpells as spell (spell.id)}
                        <li class={canCastSpell(sheet, spell) ? '' : 'line-through opacity-60'}>
                            <SpellNameTooltip {spell} />
                            <span class="text-stone-600"> (L{spell.level})</span>
                        </li>
                    {/each}
                </ul>
            {/if}
        </details>
    {/if}

    {#if showFeatures}
        <details class="group mt-2">
            <summary
                class="flex cursor-pointer list-none select-none items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-stone-500 [&::-webkit-details-marker]:hidden"
            >
                <span
                    class="inline-block w-3 shrink-0 text-[10px] text-stone-500 transition-transform group-open:rotate-90"
                    aria-hidden="true">▶</span>
                Features
            </summary>
            {#if sheet.features?.length}
                <ul class="mt-0.5 list-inside list-disc space-y-0.5 text-stone-400">
                    {#each sheet.features as feat}
                        <li><FeatureNameTooltip name={feat} /></li>
                    {/each}
                </ul>
            {/if}
            {#if nonCommonLanguages.length}
                <p class="mt-1 text-xs text-stone-500">Languages</p>
                <ul class="mt-0.5 list-inside list-disc space-y-0.5 pl-2 text-stone-400">
                    {#each nonCommonLanguages as lang}
                        <li><FeatureNameTooltip name={lang} /></li>
                    {/each}
                </ul>
            {/if}
        </details>
    {/if}

    {#if sheet.conditions.length}
        <p class="mt-2 text-red-300">Conditions: {sheet.conditions.join(', ')}</p>
    {/if}
    {#if sheet.notes}
        <p class="mt-2 text-xs italic text-stone-500">{sheet.notes}</p>
    {/if}
</div>

<style>
    .sheet-fixed-width {
        width: 280px;
        max-width: 280px;
        box-sizing: border-box;
    }
</style>
