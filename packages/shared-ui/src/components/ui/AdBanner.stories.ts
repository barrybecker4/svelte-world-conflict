import type { Meta, StoryObj } from '@storybook/svelte-vite';
import AdBanner from './AdBanner.svelte';

const meta = {
    title: 'UI/AdBanner',
    component: AdBanner,
    tags: ['autodocs'],
    argTypes: {
        adUnitId: {
            control: { type: 'text' }
        },
        adFormat: {
            control: { type: 'select' },
            options: ['auto', 'rectangle', 'horizontal', 'vertical']
        },
        fullWidthResponsive: {
            control: { type: 'boolean' }
        }
    }
} satisfies Meta<typeof AdBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        adUnitId: '1234567890',
        adFormat: 'auto',
        fullWidthResponsive: true
    }
};

export const Rectangle: Story = {
    args: {
        adUnitId: '1234567890',
        adFormat: 'rectangle',
        fullWidthResponsive: false
    }
};

export const Horizontal: Story = {
    args: {
        adUnitId: '1234567890',
        adFormat: 'horizontal',
        fullWidthResponsive: false
    }
};

export const Vertical: Story = {
    args: {
        adUnitId: '1234567890',
        adFormat: 'vertical',
        fullWidthResponsive: false
    }
};

export const WithCustomClass: Story = {
    args: {
        adUnitId: '1234567890',
        adFormat: 'auto',
        fullWidthResponsive: true,
        className: 'custom-ad-class'
    }
};
