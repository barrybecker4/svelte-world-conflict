<div class="prison-astronaut">
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" class="prison-icon">
        <!-- Astronaut (behind bars) -->
        <circle cx="12" cy="8" r="4" fill="#FFD700" stroke="#B8860B" stroke-width="1.5"/>
        <path d="M6 20C6 16 8.5 13 12 13C15.5 13 18 16 18 20" fill="#FFD700" stroke="#B8860B" stroke-width="1.5"/>
        <circle cx="10" cy="7" r="1" fill="#B8860B"/>
        <circle cx="14" cy="7" r="1" fill="#B8860B"/>
        <!-- Jail bars (in front) -->
        <line x1="3" y1="4" x2="3" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round"/>
        <line x1="7" y1="4" x2="7" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round"/>
        <line x1="11" y1="4" x2="11" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round"/>
        <line x1="15" y1="4" x2="15" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round"/>
        <line x1="19" y1="4" x2="19" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round"/>
        <line x1="2" y1="4" x2="22" y2="4" stroke="#666" stroke-width="1.2" stroke-linecap="round"/>
        <line x1="2" y1="20" x2="22" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round"/>
    </svg>
</div>

<style>
    .prison-astronaut {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, calc(-50% + 5px));
        z-index: 10;
        width: 50%;
        height: 50%;
        max-width: 56px;
        max-height: 56px;
        pointer-events: none;
    }

    .prison-icon {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.5));
    }
</style>

