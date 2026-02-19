import type { Meta, StoryObj } from '@storybook/svelte-vite';
import HistoricalStatsModal from './HistoricalStatsModal.svelte';
import LineChart from '../charts/LineChart.svelte';

const meta = {
    title: 'Modals/HistoricalStatsModal',
    component: HistoricalStatsModal,
    tags: ['autodocs'],
    argTypes: {
        isOpen: {
            control: { type: 'boolean' }
        },
        gameName: {
            control: { type: 'text' }
        },
        fetchUrl: {
            control: { type: 'text' }
        }
    }
} satisfies Meta<HistoricalStatsModal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        isOpen: true,
        gameName: 'World Conflict',
        fetchUrl: '/api/admin/stats?days=14'
    }
};

export const WithChart: Story = {
    args: {
        isOpen: true,
        gameName: 'World Conflict',
        fetchUrl: '/api/admin/stats?days=14',
        chartComponent: LineChart,
        chartComponentProps: {
            title: 'Game Statistics',
            height: '300px'
        }
    }
};

export const Closed: Story = {
    args: {
        isOpen: false,
        gameName: 'World Conflict',
        fetchUrl: '/api/admin/stats?days=14'
    }
};

export const CustomGame: Story = {
    args: {
        isOpen: true,
        gameName: 'Galactic Conflict',
        fetchUrl: '/api/admin/stats?days=30'
    }
};
