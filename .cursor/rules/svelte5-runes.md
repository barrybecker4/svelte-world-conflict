# Svelte 5 Runes Enforcement

This project uses Svelte 5 and requires the use of runes for all reactivity.

## Rules
- **Always** use Svelte 5 runes (`$state`, `$derived`, `$effect`, `$props`, etc.).
- **Never** use legacy Svelte 4 syntax:
  - Do not use `export let` for props. Use `$props()` instead.
  - Do not use `$: ` for reactive statements. Use `$derived()` or `$derived.by()` instead.
- For reactive logic shared across components, use `.svelte.ts` files and runes.
- When updating existing components, refactor any legacy syntax you encounter to use runes.

## Examples

### Correct ($props)
<script lang="ts">
  let { name = 'World', count = 0 } = $props();
</script>
