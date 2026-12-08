import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import UndoToast from '../components/UndoToast.jsx';
import PinPromptModal from '../components/PinPromptModal.jsx';
import TripJourneyLog from '../components/TripJourneyLog.jsx';

describe('UndoToast component', () => {
  it('renders nothing when toast is null', () => {
    const { container } = render(
      <UndoToast toast={null} isUndoing={false} onUndo={vi.fn()} onDismiss={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders action toast with live status role and fires onUndo / onDismiss', () => {
    const onUndo = vi.fn();
    const onDismiss = vi.fn();

    render(
      <UndoToast
        toast={{ id: 't1', kind: 'action', message: 'Expense deleted', actionId: 'act-42' }}
        isUndoing={false}
        onUndo={onUndo}
        onDismiss={onDismiss}
      />
    );

    const statusRegion = screen.getByRole('status');
    expect(statusRegion).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText('Expense deleted')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /undo/i }));
    expect(onUndo).toHaveBeenCalledWith('act-42');

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('renders reverted and error toast variants', () => {
    const { rerender } = render(
      <UndoToast
        toast={{ id: 't2', kind: 'reverted', message: 'Change reverted' }}
        isUndoing={false}
        onUndo={vi.fn()}
        onDismiss={vi.fn()}
      />
    );
    expect(screen.getByText('Change reverted')).toBeInTheDocument();

    rerender(
      <UndoToast
        toast={{ id: 't3', kind: 'error', message: 'Could not revert change.' }}
        isUndoing={false}
        onUndo={vi.fn()}
        onDismiss={vi.fn()}
      />
    );
    expect(screen.getByText('Could not revert change.')).toBeInTheDocument();
  });
});

describe('PinPromptModal component', () => {
  it('renders member details, validates 4-digit PIN, and calls onVerified on match', () => {
    const onVerified = vi.fn();
    const onClose = vi.fn();

    render(
      <PinPromptModal
        member={{ id: 'm1', name: 'Aman', role: 'admin', pin: '2580' }}
        onVerified={onVerified}
        onClose={onClose}
      />
    );

    expect(screen.getByText('Profile PIN Required')).toBeInTheDocument();
    expect(screen.getByText('Aman')).toBeInTheDocument();
    expect(screen.getByText('Admin')).toBeInTheDocument();

    const input = screen.getByPlaceholderText('••••');
    const submitBtn = screen.getByRole('button', { name: 'Unlock Profile' });

    // Short PIN validation
    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.click(submitBtn);
    expect(screen.getByText('Enter the 4-digit numeric PIN.')).toBeInTheDocument();
    expect(onVerified).not.toHaveBeenCalled();

    // Incorrect PIN validation
    fireEvent.change(input, { target: { value: '9999' } });
    fireEvent.click(submitBtn);
    expect(screen.getByText('Incorrect 4-digit PIN. Please try again.')).toBeInTheDocument();
    expect(onVerified).not.toHaveBeenCalled();

    // Matching PIN unlocks
    fireEvent.change(input, { target: { value: '2580' } });
    fireEvent.click(submitBtn);
    expect(onVerified).toHaveBeenCalledWith('m1');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('TripJourneyLog component', () => {
  const trip = { startDate: '2026-12-04', endDate: '2026-12-06', currency: 'INR' };
  const stops = [
    { id: 's1', name: 'Delhi', arrivalAt: '2026-12-04T06:00', travelModeToNext: 'train' },
    { id: 's2', name: 'Jaipur', arrivalAt: '2026-12-04T10:45', travelModeToNext: 'car/cab' },
  ];
  const members = [
    { id: 'm1', name: 'Aman', homeCity: 'Delhi', joinStopId: 's1', leaveStopId: 's2', joinedAt: '2026-12-04T06:00' },
  ];
  const expenses = [
    { id: 'e1', title: 'Jaipur Hotel', amountMinor: 900000, date: '2026-12-04', paidBy: 'm1', splitAmong: ['m1'], isFixedUpfront: true },
  ];

  it('renders empty state when there are no journey events', () => {
    render(<TripJourneyLog trip={trip} stops={[]} members={[]} expenses={[]} />);
    expect(screen.getByText('No journey events match the current filter.')).toBeInTheDocument();
  });

  it('renders chronological events and supports Route & Joins filter and spotlight clear', () => {
    const onClearSpotlight = vi.fn();
    render(
      <TripJourneyLog
        trip={trip}
        stops={stops}
        members={members}
        expenses={expenses}
        selectedMemberId="m1"
        onClearSpotlight={onClearSpotlight}
      />
    );

    expect(screen.getByText('Trip Journey Log')).toBeInTheDocument();
    expect(screen.getByText(/paid ₹9,000 for Jaipur Hotel/i)).toBeInTheDocument();
    expect(screen.getByText(/Delhi → Jaipur/i)).toBeInTheDocument();

    // Filter to route & join events only
    fireEvent.click(screen.getByRole('button', { name: /Route & Joins/i }));
    expect(screen.queryByText(/paid ₹9,000 for Jaipur Hotel/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Delhi → Jaipur/i)).toBeInTheDocument();

    // Spotlight clear button
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
    expect(onClearSpotlight).toHaveBeenCalledTimes(1);
  });
});
