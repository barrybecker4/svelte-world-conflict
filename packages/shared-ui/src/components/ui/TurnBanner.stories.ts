import type { Meta, StoryObj } from '@storybook/svelte-vite';
import TurnBanner from './TurnBanner.svelte';

const meta = {
    title: 'UI/TurnBanner',
    component: TurnBanner,
    tags: ['autodocs'],
    parameters: {
        layout: 'fullscreen',
        backgrounds: { default: 'dark' }
    }
} satisfies Meta<typeof TurnBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

const samplePlayer = { name: 'Commander', slotIndex: 0, color: '#60a5fa' };

export const Turn: Story = {
    args: {
        player: samplePlayer,
        isVisible: true,
        type: 'turn',
        duration: 0
    }
};

export const Elimination: Story = {
    args: {
        player: samplePlayer,
        isVisible: true,
        type: 'elimination',
        bannerText: 'Player eliminated',
        duration: 0
    }
};

export const Victory: Story = {
    args: {
        isVisible: true,
        type: 'victory',
        winner: samplePlayer,
        duration: 0
    }
};
