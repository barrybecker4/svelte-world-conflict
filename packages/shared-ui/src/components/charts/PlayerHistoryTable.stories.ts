import type { Meta, StoryObj } from '@storybook/svelte-vite';
import PlayerHistoryTableStoryDemo from './PlayerHistoryTable.story-demo.svelte';

const meta = {
    title: 'Charts/PlayerHistoryTable',
    component: PlayerHistoryTableStoryDemo,
    tags: ['autodocs'],
    parameters: {
        layout: 'fullscreen',
        backgrounds: { default: 'dark' }
    },
    argTypes: {
        hoverColor: {
            control: { type: 'color' }
        }
    }
} satisfies Meta<typeof PlayerHistoryTableStoryDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        rows: [
            { date: '2026-06-28', names: ['Alice', 'Bob'] },
            { date: '2026-06-27', names: ['Carol', 'Dave', 'Eve'] },
            { date: '2026-06-26', names: ['Alice'] }
        ]
    }
};

export const CustomHoverColor: Story = {
    args: {
        rows: [
            { date: '2026-06-28', names: ['Alice', 'Bob'] },
            { date: '2026-06-27', names: ['Carol'] }
        ],
        hoverColor: 'rgba(16, 185, 129, 0.15)'
    }
};

export const NoPlayers: Story = {
    args: {
        rows: [
            { date: '2026-06-28', names: [] },
            { date: '2026-06-27', names: ['Alice'] }
        ]
    }
};

export const EmptyHistory: Story = {
    args: {
        rows: []
    }
};
