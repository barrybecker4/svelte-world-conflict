import type { Meta, StoryObj } from '@storybook/svelte-vite';
import { compactModalStoryParameters } from '../../../.storybook/modalStoryParameters';
import ConfirmationModal from './ConfirmationModal.svelte';

const meta = {
    title: 'Modals/ConfirmationModal',
    component: ConfirmationModal,
    tags: ['autodocs'],
    parameters: compactModalStoryParameters,
    argTypes: {
        isOpen: {
            control: { type: 'boolean' }
        },
        title: {
            control: { type: 'text' }
        },
        message: {
            control: { type: 'text' }
        },
        subMessage: {
            control: { type: 'text' }
        },
        confirmText: {
            control: { type: 'text' }
        },
        cancelText: {
            control: { type: 'text' }
        },
        variant: {
            control: { type: 'select' },
            options: ['danger', 'warning', 'primary']
        }
    }
} satisfies Meta<typeof ConfirmationModal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        isOpen: true,
        title: 'Confirm Action',
        message: 'Are you sure you want to proceed?',
        subMessage: '',
        confirmText: 'Confirm',
        cancelText: 'Cancel',
        variant: 'danger'
    }
};

export const DangerVariant: Story = {
    args: {
        isOpen: true,
        title: 'Delete Item',
        message: 'This action cannot be undone.',
        subMessage: 'Are you absolutely sure?',
        confirmText: 'Delete',
        cancelText: 'Cancel',
        variant: 'danger'
    }
};

export const WarningVariant: Story = {
    args: {
        isOpen: true,
        title: 'Warning',
        message: 'This action may have unintended consequences.',
        subMessage: 'Please review before proceeding.',
        confirmText: 'Continue',
        cancelText: 'Cancel',
        variant: 'warning'
    }
};

export const PrimaryVariant: Story = {
    args: {
        isOpen: true,
        title: 'Confirm',
        message: 'Do you want to continue?',
        subMessage: '',
        confirmText: 'Yes',
        cancelText: 'No',
        variant: 'primary'
    }
};

export const WithSubMessage: Story = {
    args: {
        isOpen: true,
        title: 'Leave Game',
        message: 'Are you sure you want to leave?',
        subMessage: 'Your progress will be saved.',
        confirmText: 'Leave',
        cancelText: 'Stay',
        variant: 'warning'
    }
};

export const LongMessage: Story = {
    args: {
        isOpen: true,
        title: 'Important Notice',
        message:
            'This is a very long message that explains the consequences of this action in detail. Please read carefully before proceeding.',
        subMessage: 'Additional information about what will happen.',
        confirmText: 'I Understand',
        cancelText: 'Cancel',
        variant: 'danger'
    }
};
