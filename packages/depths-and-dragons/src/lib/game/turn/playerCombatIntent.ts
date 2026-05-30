import type { ChatMessage } from '../types';

const OFFENSIVE_ACTION_RE =
    /\b(attack|fight|kill|strike|hit|shoot|swing|slash|stab|punch|kick|smite|cast|fireball|charge|slay|destroy|murder|behead|cleave|hack|impale|execute|assault|engage|battle|wrestle|grapple|weapon|draw|unsheathe|shoot|bow|arrow|sword|dagger|axe|mace|spear|pinky)\b/i;

const PASSIVE_STANCE_RE =
    /\b(play dead|play-dead|lie down|lay down|stand still|do nothing|take it|play possum|feign|pretend(?:ing)? to be dead|remain still|stay down|hold still|don't move|dont move|play dead|cower|huddle|curl up|surrender|give up|wait(?:ing)?(?: for)?(?: them| the| it)? to|brace(?: myself| yourself| themselves)?|passive)\b/i;

/** True when player messages request PC attacks or offensive combat this beat. */
export function playerRequestedPcAttacks(messages: ChatMessage[]): boolean {
    const playerText = messages
        .filter((m) => m.authorSlot !== 'DM')
        .map((m) => m.text)
        .join('\n');
    if (!playerText.trim()) return false;
    if (PASSIVE_STANCE_RE.test(playerText)) return false;
    return OFFENSIVE_ACTION_RE.test(playerText);
}
