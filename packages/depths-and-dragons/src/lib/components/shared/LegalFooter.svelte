<script lang="ts">
    import { UNOFFICIAL_DISCLAIMER } from '#lib/config/gameBranding.js';
</script>

<footer class="legal-footer legal-footer--modal" aria-label="Legal notices">
    <p>{UNOFFICIAL_DISCLAIMER}</p>
    <p>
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

    .legal-footer p {
        margin: 0 0 0.5rem;
    }

    .legal-footer a {
        color: rgb(251 191 36);
        text-decoration: underline;
    }

    .legal-footer a:hover {
        color: rgb(253 224 71);
    }
</style>
