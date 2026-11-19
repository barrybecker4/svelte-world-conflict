<script lang="ts">
    import { HOME_FOOTER_NOTICE, UNOFFICIAL_DISCLAIMER } from '#lib/config/gameBranding.js';

    let { compact = false }: { compact?: boolean } = $props();
</script>

<footer
    class="legal-footer"
    class:legal-footer--modal={!compact}
    class:legal-footer--compact={compact}
    aria-label="Legal notices"
>
    <p>
        {compact ? HOME_FOOTER_NOTICE : UNOFFICIAL_DISCLAIMER}
        <a href="/ATTRIBUTION.md">Full attribution &amp; licenses</a>
    </p>
</footer>

<style>
    .legal-footer {
        font-size: 0.7rem;
        line-height: 1.45;
        color: rgb(148 163 184);
    }

    .legal-footer--modal {
        padding: 0;
        max-width: none;
        border-top: none;
    }

    .legal-footer--compact {
        max-width: min(100%, 36rem);
        margin-top: 1.5rem;
        text-align: center;
    }

    .legal-footer p {
        margin: 0 0 0.5rem;
    }

    .legal-footer a {
        color: rgb(52 211 153);
        text-decoration: underline;
    }

    .legal-footer a:hover {
        color: rgb(110 231 183);
    }
</style>
