import type { Meta, StoryObj } from '@storybook/svelte-vite';
import TurnBannerStoryDemo from './TurnBannerStoryDemo.svelte';

const meta = {
    title: 'UI/TurnBanner',
    component: TurnBannerStoryDemo,
    tags: ['autodocs'],
    parameters: {
        layout: 'fullscreen',
        backgrounds: { default: 'dark' }
    }
} satisfies Meta<typeof TurnBannerStoryDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

const samplePlayer = { name: 'Commander', slotIndex: 0, color: '#60a5fa' };

/** duration 0 = persist until tap (Storybook preview). */
export const Turn: Story = {
    args: {
        player: samplePlayer,
        type: 'turn',
        duration: 0
    }
};

export const Elimination: Story = {
    args: {
        player: samplePlayer,
        type: 'elimination',
        bannerText: 'Player eliminated',
        duration: 0
    }
};

export const Victory: Story = {
    args: {
        type: 'victory',
        winner: samplePlayer,
        duration: 0
    }
};

export const LongName: Story = {
    args: {
        player: { name: 'Commander With An Extremely Long Player Name', slotIndex: 0, color: '#60a5fa' },
        type: 'turn',
        bannerText: 'Commander With An Extremely Long Player Name, your turn to roll dice',
        duration: 0
    },
    parameters: {
        viewport: { defaultViewport: 'mobile' }
    }
};

export const TimedDismiss: Story = {
    args: {
        player: samplePlayer,
        type: 'turn',
        duration: 3000
    }
};
